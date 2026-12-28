package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.assistida.ia.ContextoIa;
import br.com.treinos.api.importacao.assistida.ia.CreditosDaLeitura;
import br.com.treinos.api.importacao.assistida.ia.LeitorDeFormatoConhecido;
import br.com.treinos.api.importacao.assistida.ia.ResultadoInterpretacao;
import br.com.treinos.api.importacao.assistida.ia.RoteadorInterpretadorIa;
import br.com.treinos.api.leitura.Alvo;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/**
 * A parte de treino, dieta e mobilidade da leitura única: extrai o texto, deixa o código ler o formato conhecido e, no
 * resto, chama a IA só com o alvo. Sem IA (desligada, fora do ar, sem limite ou sem créditos) volta o texto, que o app lê com o leitor
 * dele: o servidor não devolve o palpite das regras, que inventariam repetições. Nada é gravado aqui e nada vai a log.
 */
@Component
public class LeitorDoPlano {

    /** O mesmo teto do texto colado no app. */
    static final int TEXTO_MAXIMO = 30_000;
    /** {@code aviso} quando o portão de saúde do aluno barra a IA; o primeiro item de {@code avisos} diz o motivo. */
    static final String IA_BLOQUEADA = "IA_BLOQUEADA";
    private static final Set<String> FORMATOS = Set.of("PDF", "DOCX", "JPG", "PNG");
    /** Extrações ao mesmo tempo na API toda: a fila é por consultoria e sozinha não limita a memória. */
    private static final Semaphore EXTRAINDO = new Semaphore(2, true);

    /**
     * {@code aviso}: por que a IA não leu ({@code null} quando leu, ou quando o formato é conhecido). {@code texto}: o que
     * saiu do arquivo, para o leitor do app.
     */
    public record PropostaDoPlano(ConteudoTreino treino, ConteudoDieta dieta, ConteudoMobilidade mobilidade, String texto,
                                  boolean lidoComIa, String aviso, List<String> avisos) {
        @Override
        public String toString() {
            return "PropostaDoPlano[***]";
        }
    }

    private final ImportacaoAssistidaService importacao;
    private final RoteadorInterpretadorIa roteador;
    private final ReceitaService receitas;

    public LeitorDoPlano(ImportacaoAssistidaService importacao, RoteadorInterpretadorIa roteador, ReceitaService receitas) {
        this.importacao = importacao;
        this.roteador = roteador;
        this.receitas = receitas;
    }

    /** Confere a entrada e carrega o que é da consultoria, no pedido; devolve o trabalho que roda na fila. */
    public Function<Consumer<String>, Object> preparar(Alvo alvo, String texto, MultipartFile arquivo,
                                                       boolean ergogenicos, Supplier<String> bloqueio) throws IOException {
        boolean colado = texto != null && !texto.isBlank();
        if (colado == (arquivo != null)) {
            throw new BadRequestException("Envie o texto ou o arquivo.", "ENTRADA_INVALIDA");
        }
        byte[] bytes;
        String formato;
        if (colado) {
            if (texto.length() > TEXTO_MAXIMO) {
                throw new BadRequestException("O texto passa do tamanho máximo.", "ARQUIVO_GRANDE_DEMAIS");
            }
            bytes = texto.getBytes(StandardCharsets.UTF_8);
            formato = "TEXTO_LIVRE";
        } else {
            if (arquivo.isEmpty()) {
                throw new BadRequestException("O arquivo enviado está vazio.", "ARQUIVO_VAZIO");
            }
            if (arquivo.getSize() > ImportacaoAssistidaService.BYTES_POR_ARQUIVO) {
                throw new BadRequestException("O arquivo passa do tamanho máximo.", "ARQUIVO_GRANDE_DEMAIS");
            }
            byte[] recebido = arquivo.getBytes();
            formato = ImportacaoAssistidaService.detectarFormato(
                    ImportacaoAssistidaService.nomeLimpo(arquivo.getOriginalFilename(), "documento"), recebido,
                    roteador.arquivoVaiAoProvedor());
            if (!FORMATOS.contains(formato)) {
                throw new BadRequestException("Envie um arquivo PDF, DOCX ou uma foto.", "FORMATO_NAO_SUPORTADO");
            }
            bytes = ImportacaoAssistidaService.imagemSemMetadados(formato, recebido);
        }
        Map<String, String> dicionario = importacao.dicionarioDe(
                alvo == Alvo.MOBILIDADE ? ChaveDoTermo.MOBILIDADE : ChaveDoTermo.EXERCICIO);
        Map<String, String> alimentos = alvo == Alvo.DIETA ? importacao.dicionarioDe(ChaveDoTermo.ALIMENTO) : Map.of();
        ConteudoTreino.Metodologia metodologia = receitas.metodologiaPadrao().orElse(null);
        ConfiguracaoConsultoria configuracao = metodologia != null && metodologia.configuracao() != null
                ? metodologia.configuracao() : ConfiguracaoConsultoria.padrao();
        var preparo = new ImportacaoAssistidaService.PreparoProcessamento(null, dicionario, List.of(), List.of(), metodologia,
                configuracao, alimentos);
        return etapa -> ler(alvo, formato, bytes, preparo, ergogenicos, bloqueio, etapa);
    }

    PropostaDoPlano ler(Alvo alvo, String formato, byte[] bytes, ImportacaoAssistidaService.PreparoProcessamento preparo,
                        boolean ergogenicos, Supplier<String> bloqueio, Consumer<String> etapa) {
        etapa.accept("TEXTO");
        ResultadoExtracao extracao;
        EXTRAINDO.acquireUninterruptibly();
        try {
            extracao = ImportacaoAssistidaService.extrairArquivo(formato, "documento", bytes);
        } catch (ExtracaoRecusadaException e) {
            throw new BadRequestException("Não foi possível ler este arquivo.", e.codigo());
        } finally {
            EXTRAINDO.release();
        }
        // Pelos blocos: o texto completo do PDF leva os marcadores de página.
        String texto = extracao.blocos().stream().map(BlocoTexto::conteudo).collect(Collectors.joining("\n")).strip();
        ContextoIa contexto = roteador.comArquivoSeCouber(new ContextoIa("documento", formato, blocosSemContatos(alvo, extracao.blocos()),
                        semContatos(alvo, extracao.textoCompleto()), ImportacaoAssistidaService.tiposParaOContexto(preparo.configuracao()),
                        preparo.dicionario()).comAlimentos(preparo.dicionarioDeAlimentos()).comAlvo(alvo), bytes,
                extracao.metadados() == null ? null : String.valueOf(extracao.metadados().get("cobertura")));
        boolean incompleto = extracao.metadados() != null && "PARCIAL".equals(extracao.metadados().get("cobertura"));

        // A mobilidade não tem leitor no servidor: sem IA, quem lê o texto é o do app.
        if (alvo == Alvo.MOBILIDADE && !roteador.iaLigada()) {
            return semIa(texto, "ENVIO_DESLIGADO", incompleto);
        }
        RoteadorInterpretadorIa.ExecucaoInterpretacao execucao;
        String bloqueada = bloqueio.get(); // o mais perto possível do envio: a espera e a extração já passaram
        if (bloqueada == null) {
            etapa.accept(roteador.iaLigada() ? "IA" : "CODIGO");
            execucao = roteador.interpretarComModo(contexto, null, preparo.configuracao());
        } else {
            // só o que o código lê sozinho
            etapa.accept("CODIGO");
            var conhecido = roteador.lerFormatoConhecido(contexto, preparo.configuracao());
            if (conhecido == null) return barrada(texto, bloqueada, incompleto);
            execucao = new RoteadorInterpretadorIa.ExecucaoInterpretacao(conhecido, "REGRAS", "regras", false,
                    LeitorDeFormatoConhecido.MOTIVO);
        }
        execucao = ImportacaoAssistidaService.comTiposDaMetodologia(execucao, preparo);
        boolean comIa = "IA".equals(execucao.modoEfetivo());
        if (!comIa && !LeitorDeFormatoConhecido.MOTIVO.equals(execucao.motivoFallback())) {
            return semIa(texto, execucao.motivoFallback() == null ? "ENVIO_DESLIGADO" : execucao.motivoFallback(), incompleto);
        }
        if (alvo == Alvo.MOBILIDADE) {
            var mobilidade = execucao.resultado().mobilidade();
            return mobilidade == null ? semIa(texto, null, incompleto)
                    : new PropostaDoPlano(null, null, mobilidade, texto, true, null, avisos(incompleto, List.of()));
        }
        List<ResultadoInterpretacao.PropostaGrupo> comConteudo = execucao.resultado().grupos().stream()
                .filter(g -> alvo == Alvo.TREINO ? temTreino(g) : g.dieta() != null).toList();
        if (comConteudo.size() > 1) {
            throw new ValidacaoException("Este arquivo parece ter mais de uma pessoa. Use a importação assistida.",
                    "VARIAS_PESSOAS", List.of());
        }
        if (comConteudo.isEmpty()) {
            return semIa(texto, null, incompleto);
        }
        ResultadoInterpretacao.PropostaGrupo g = comConteudo.getFirst();
        ConteudoDieta dieta = alvo != Alvo.DIETA ? null : ergogenicos ? g.dieta() : g.dieta().semErgogenicos();
        return new PropostaDoPlano(alvo == Alvo.TREINO ? g.treino() : null, dieta, null, texto, comIa, null,
                avisos(incompleto, g.avisos()));
    }

    /**
     * O texto que vai ao provedor, sem CPF, e-mail, telefone nem CEP: o editor não usa nenhum deles (na importação de alunos
     * eles são o cadastro e vão). Na mobilidade a linha com link fica como está: o número de um vídeo parece telefone.
     */
    private static String semContatos(Alvo alvo, String texto) {
        return texto == null ? null : texto.lines()
                .map(l -> alvo == Alvo.MOBILIDADE && l.contains("http") ? l : RedatorLgpdImportacao.redigir(l).textoRedigido())
                .collect(Collectors.joining("\n"));
    }

    /** Os blocos seguem o texto enviado: a parte cortada pela IA é achada neles, pelo conteúdo, para as regras lerem. */
    private static List<BlocoTexto> blocosSemContatos(Alvo alvo, List<BlocoTexto> blocos) {
        return blocos.stream().map(b -> new BlocoTexto(b.titulo(), semContatos(alvo, b.conteudo()),
                b.identificadorOrigem(), b.linhaOuPagina(), b.grupos())).toList();
    }

    private static boolean temTreino(ResultadoInterpretacao.PropostaGrupo g) {
        return g.treino() != null && g.treino().sessoes() != null
                && g.treino().sessoes().stream().anyMatch(s -> !s.exercicios().isEmpty());
    }

    /** Sem leitura do servidor: o app lê o texto. Sem texto (foto ou escaneado) não sobra nada a fazer. */
    private static PropostaDoPlano semIa(String texto, String motivo, boolean incompleto) {
        if (texto.isBlank() && CreditosDaLeitura.SEM_SALDO.equals(motivo)) {
            throw new ConflictException("Seus créditos de IA acabaram e este arquivo não tem texto selecionável. Cole o texto.",
                    CreditosDaLeitura.SEM_SALDO);
        }
        if (texto.isBlank()) {
            throw new ValidacaoException(
                    "Este arquivo não tem texto selecionável e a leitura com IA não está disponível. Cole o texto.",
                    "ARQUIVO_SEM_TEXTO", List.of());
        }
        return new PropostaDoPlano(null, null, null, texto, false, motivo, avisos(incompleto, List.of()));
    }

    private static PropostaDoPlano barrada(String texto, String motivo, boolean incompleto) {
        String frase = "A IA não leu. " + motivo;
        if (texto.isBlank()) {
            throw new ValidacaoException(frase + " Este arquivo não tem texto selecionável: cole o texto.", "ARQUIVO_SEM_TEXTO", List.of());
        }
        return new PropostaDoPlano(null, null, null, texto, false, IA_BLOQUEADA, avisos(incompleto, List.of(frase)));
    }

    private static List<String> avisos(boolean incompleto, List<String> daLeitura) {
        if (!incompleto) {
            return daLeitura;
        }
        List<String> todos = new ArrayList<>(daLeitura);
        todos.add("Parte do arquivo não foi lida (página sem texto ou arquivo longo demais). Confira.");
        return List.copyOf(todos);
    }
}
