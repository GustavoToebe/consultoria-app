package br.com.treinos.api.exames;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.exames.ArquivoDeExameService.Original;
import br.com.treinos.api.exames.ExameDtos.Coleta;
import br.com.treinos.api.exames.ExameDtos.MarcadorProposto;
import br.com.treinos.api.exames.ExameDtos.PropostaDoExame;
import br.com.treinos.api.importacao.assistida.BlocoTexto;
import br.com.treinos.api.importacao.assistida.ExtracaoRecusadaException;
import br.com.treinos.api.importacao.assistida.ExtratorPdf;
import br.com.treinos.api.importacao.assistida.ResultadoExtracao;
import br.com.treinos.api.importacao.assistida.ia.CreditosDaLeitura;
import br.com.treinos.api.leitura.Alvo;
import br.com.treinos.api.leitura.Leitura;
import br.com.treinos.api.leitura.LeituraDto;
import br.com.treinos.api.leitura.Leituras;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/**
 * A leitura do laudo no motor da leitura única: o código lê o texto primeiro, a IA só entra no que sobrar e nada é gravado.
 * Serve ao laudo recém-anexado (antes de o exame existir) e aos arquivos de um exame salvo. {@code doAluno}: quem pede é o
 * próprio aluno.
 */
@Service
public class LeituraDeExameService {

    private final ExameService exames;
    private final ArquivoDeExameService arquivos;
    private final LeitorDeExameIa leitor;
    private final Leituras leituras;

    public LeituraDeExameService(ExameService exames, ArquivoDeExameService arquivos, LeitorDeExameIa leitor, Leituras leituras) {
        this.exames = exames;
        this.arquivos = arquivos;
        this.leitor = leitor;
        this.leituras = leituras;
    }

    /** Laudo que ainda não foi salvo: os arquivos só vivem na memória desta leitura. */
    public LeituraDto dosArquivos(UsuarioAutenticado eu, UUID alunoId, List<byte[]> recebidos, boolean doAluno) {
        return iniciar(eu, alunoId, null, ArquivoDeExameService.paraLeitura(recebidos), doAluno);
    }

    public LeituraDto doExame(UsuarioAutenticado eu, UUID alunoId, UUID exameId, boolean doAluno) {
        return iniciar(eu, alunoId, exameId, arquivos.doExame(alunoId, exameId, doAluno), doAluno);
    }

    public LeituraDto buscar(UsuarioAutenticado eu, UUID alunoId, UUID leituraId) {
        return leituras.buscar(leituraId, eu.usuarioId(), doAluno(alunoId));
    }

    public void cancelar(UsuarioAutenticado eu, UUID alunoId, UUID leituraId) {
        leituras.cancelar(leituraId, eu.usuarioId(), doAluno(alunoId));
    }

    private static Predicate<Leitura> doAluno(UUID alunoId) {
        return l -> l.getAlvo() == Alvo.EXAME && alunoId.equals(l.getAlunoId());
    }

    private LeituraDto iniciar(UsuarioAutenticado eu, UUID alunoId, UUID exameId, List<Original> laudo, boolean doAluno) {
        ExameService.ContextoDaLeitura contexto = exames.prepararLeitura(alunoId, exameId, leitor.disponivel());
        // Sem a IA, foto não tem como ser lida: a recusa sai na hora, sem abrir leitura.
        if (!podeIrAIa(contexto) && laudo.stream().noneMatch(a -> "PDF".equals(a.tipo()))) {
            throw semIa();
        }
        Predicate<Set<String>> pode = doAluno ? codigos -> true
                : codigos -> codigos.contains("EXAME_ALTERAR") && codigos.contains("ALUNO_SENSIVEL_LER");
        return leituras.iniciar(Alvo.EXAME, eu.usuarioId(), alunoId, pode,
                etapa -> ler(laudo, exames.reconferirLeitura(alunoId, eu.usuarioId(), doAluno), etapa));
    }

    private boolean podeIrAIa(ExameService.ContextoDaLeitura contexto) {
        return leitor.disponivel() && contexto.aceitouOAviso();
    }

    /** Só a IA leria: diz se é porque ela está desligada ou porque falta o aceite do aluno. */
    private RuntimeException semIa() {
        return leitor.disponivel()
                ? new ConflictException("O aluno precisa aceitar a versão atual do aviso de privacidade no aplicativo para o laudo ser "
                        + "lido por inteligência artificial. Preencha os valores à mão.", "EXAME_LEITURA_SEM_ACEITE")
                : ExameException.leituraIndisponivel();
    }

    PropostaDoExame ler(List<Original> laudo, ExameService.ContextoDaLeitura contexto, Consumer<String> etapa) {
        etapa.accept("TEXTO");
        List<String> textos = new ArrayList<>();
        List<Original> inteiros = new ArrayList<>();
        for (Original arquivo : laudo) {
            String texto = textoDo(arquivo);
            if (texto == null) {
                inteiros.add(arquivo);
            } else {
                textos.add(texto);
            }
        }
        String junto = String.join("\n", textos);
        LaudoEmTexto.Leitura codigo = null;
        if (!textos.isEmpty()) {
            etapa.accept("CODIGO");
            codigo = LaudoEmTexto.ler(junto, contexto.conhecidos());
            if (inteiros.isEmpty() && !codigo.sobrou() && !codigo.marcadores().isEmpty()) {
                return doCodigo(codigo, null);
            }
        }
        if (!podeIrAIa(contexto)) {
            if (codigo == null) {
                throw semIa();
            }
            return doCodigo(codigo, "IA_DESLIGADA");
        }
        etapa.accept("IA");
        List<Coleta> coletas;
        try {
            coletas = leitor.ler(textos.stream()
                    .map(t -> LaudoEmTexto.semIdentificacao(t, contexto.nomeDoAluno(), contexto.conhecidos())).toList(), inteiros);
        } catch (ExameException e) {
            if (codigo == null || codigo.marcadores().isEmpty()) {
                throw e;
            }
            return doCodigo(codigo, "IA_FALHOU");
        } catch (ConflictException e) { // sem créditos de IA
            if (codigo == null) {
                throw new ConflictException("Seus créditos de IA acabaram e este laudo não tem texto para ler sem ela. Digite os valores.",
                        CreditosDaLeitura.SEM_SALDO);
            }
            return doCodigo(codigo, CreditosDaLeitura.SEM_SALDO);
        }
        // A IA sem nada não apaga o que o código já tinha lido.
        if (coletas.isEmpty() && codigo != null && !codigo.marcadores().isEmpty()) {
            return doCodigo(codigo, "IA_FALHOU");
        }
        // Sem texto de todos os arquivos não há como conferir o que veio da foto.
        return new PropostaDoExame(inteiros.isEmpty() ? conferidas(coletas, junto) : coletas, true, null);
    }

    private static List<Coleta> conferidas(List<Coleta> coletas, String texto) {
        return coletas.stream().map(c -> new Coleta(c.dataColeta(), c.laboratorio(), c.marcadores().stream()
                .map(m -> new MarcadorProposto(m.nome(), m.valor(), m.unidade(), m.faixaDoLaudo(), m.foraDaFaixaNoLaudo(),
                        !LaudoEmTexto.estaNoLaudo(m.valor(), texto)))
                .toList())).toList();
    }

    private static PropostaDoExame doCodigo(LaudoEmTexto.Leitura codigo, String aviso) {
        List<Coleta> coletas = codigo.marcadores().isEmpty() ? List.of() : List.of(new Coleta(codigo.dataColeta(), null,
                codigo.marcadores().stream().limit(RegrasDoExame.MARCADORES_POR_EXAME).toList()));
        return new PropostaDoExame(coletas, false, aviso);
    }

    /** O texto de um PDF que o tem em todas as páginas; foto e escaneado (mesmo em parte) vão inteiros ({@code null}). */
    static String textoDo(Original arquivo) {
        if (!"PDF".equals(arquivo.tipo())) {
            return null;
        }
        try {
            ResultadoExtracao extracao = ExtratorPdf.extrair("laudo.pdf", arquivo.bytes());
            Object cobertura = extracao.metadados() == null ? null : extracao.metadados().get("cobertura");
            String texto = extracao.blocos().stream().map(BlocoTexto::conteudo).collect(Collectors.joining("\n"));
            return texto.isBlank() || "SEM_TEXTO".equals(cobertura) || "PARCIAL".equals(cobertura) ? null : texto;
        } catch (ExtracaoRecusadaException e) {
            return null;
        }
    }
}
