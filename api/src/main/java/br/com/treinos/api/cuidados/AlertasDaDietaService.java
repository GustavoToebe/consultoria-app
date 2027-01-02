package br.com.treinos.api.cuidados;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.CatalogoAlimento;
import br.com.treinos.api.biblioteca.CatalogoAlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.FatoresDoAlimento;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Comida;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Motivo;
import br.com.treinos.api.cuidados.CuidadoDtos.AlergenosDaDieta;
import br.com.treinos.api.cuidados.CuidadoDtos.AlimentoComAlergeno;
import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Alertas de alérgeno na dieta: o que o aluno não pode comer, calculado na hora (nada é gravado dentro do plano). Número fixo
 * de consultas, qualquer que seja o tamanho do plano. Chave {@code TREINOS_CUIDADOS_ALERTAS}, ligada por padrão: desligada,
 * nenhum aviso e nenhuma confirmação. Dado de saúde: nada vai a log, auditoria nem mensagem de erro.
 */
@Service
public class AlertasDaDietaService {

    /** Um lugar do conteúdo (item ou substituto) que a publicação ainda precisa confirmar. */
    public record Pendencia(String caminho, UUID alimentoId, UUID cuidadoId, int revisao) {
    }

    private final boolean ligados;
    private final CuidadoSaudeRepository cuidados;
    private final CuidadoDispensaRepository dispensas;
    private final AlunoRepository alunos;
    private final AlimentoRepository alimentos;
    private final CatalogoAlimentoRepository catalogo;
    private final ClassificacaoDeAlergenos classificacao;

    public AlertasDaDietaService(@Value("${treinos.cuidados.alertas:true}") boolean ligados, CuidadoSaudeRepository cuidados,
                                 CuidadoDispensaRepository dispensas, AlunoRepository alunos, AlimentoRepository alimentos,
                                 CatalogoAlimentoRepository catalogo, ClassificacaoDeAlergenos classificacao) {
        this.ligados = ligados;
        this.cuidados = cuidados;
        this.dispensas = dispensas;
        this.alunos = alunos;
        this.alimentos = alimentos;
        this.catalogo = catalogo;
        this.classificacao = classificacao;
    }

    /**
     * Para o editor do treinador: todo alimento da biblioteca e do catálogo que o aluno não pode, para o seletor, a troca e o
     * rascunho ainda não salvo. Sem {@code veSaude} vai só quais alimentos têm restrição, sem o motivo.
     */
    @Transactional(readOnly = true)
    public AlergenosDaDieta paraEquipe(UUID alunoId, boolean veSaude) {
        if (alunos.findById(alunoId).isEmpty()) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        List<Cuidado> doAluno = relevantes(alunoId);
        if (doAluno.isEmpty()) {
            return AlergenosDaDieta.NADA;
        }
        Map<UUID, Comida> comidas = comidas(catalogo.findAll(), alimentos.findAll());
        AlergenosDaDieta tudo = resposta(doAluno, comidas);
        return veSaude ? tudo : tudo.semMotivo();
    }

    /** Para o próprio aluno, só dos alimentos destes conteúdos; nulo sem cuidado que marque alimento. */
    @Transactional(readOnly = true)
    public AlergenosDaDieta doAluno(UUID alunoId, ConteudoDieta conteudo) {
        if (conteudo == null) {
            return null;
        }
        List<Cuidado> doAluno = relevantes(alunoId);
        return doAluno.isEmpty() ? null : resposta(doAluno, comidas(ids(conteudo)));
    }

    /** Os lugares do conteúdo com alimento que o aluno não pode e que ainda não foram mantidos neste plano. */
    @Transactional(readOnly = true)
    public List<Pendencia> pendentes(UUID alunoId, UUID planoId, ConteudoDieta conteudo) {
        List<Cuidado> doAluno = relevantes(alunoId);
        if (doAluno.isEmpty()) {
            return List.of();
        }
        Set<String> mantidos = dispensas.findByPlanoId(planoId).stream()
                .map(d -> chave(d.getCuidadoId(), d.getCuidadoRevisao(), d.getAlimentoId())).collect(Collectors.toSet());
        Map<UUID, Comida> comidas = comidas(ids(conteudo));
        Map<UUID, List<Motivo>> motivos = comidas.values().stream().collect(Collectors.toMap(Comida::id,
                x -> CruzamentoDeAlergenos.motivos(x, doAluno, classificacao::de)));
        List<Pendencia> saida = new ArrayList<>();
        for (Lugar l : lugares(conteudo)) {
            Comida comida = comidas.get(l.alimentoId());
            if (comida == null) {
                continue;
            }
            for (Motivo m : motivos.get(comida.id())) {
                boolean vale = !m.peloNome() || CruzamentoDeAlergenos.mesmoNome(l.nome(), comida.nome());
                if (vale && !mantidos.contains(chave(m.cuidadoId(), m.revisao(), comida.id()))) {
                    saida.add(new Pendencia(l.caminho(), comida.id(), m.cuidadoId(), m.revisao()));
                }
            }
        }
        return saida;
    }

    /** O treinador confirmou e publicou: fica registrado quem manteve o quê. Na mesma transação da publicação. */
    @Transactional
    public void registrarMantidos(UUID alunoId, UUID planoId, ConteudoDieta conteudo, UUID usuarioId) {
        pendentes(alunoId, planoId, conteudo).stream()
                .collect(Collectors.toMap(p -> chave(p.cuidadoId(), p.revisao(), p.alimentoId()), p -> p, (a, b) -> a, LinkedHashMap::new))
                .values().forEach(p -> dispensas.save(
                        new CuidadoDispensa(p.cuidadoId(), p.revisao(), planoId, p.alimentoId(), usuarioId)));
    }

    private static String chave(UUID cuidadoId, int revisao, UUID alimentoId) {
        return cuidadoId + ":" + revisao + ":" + alimentoId;
    }

    private List<Cuidado> relevantes(UUID alunoId) {
        if (!ligados) {
            return List.of();
        }
        return cuidados.doAluno(alunoId).stream().filter(c -> CruzamentoDeAlergenos.entra(c.getDados()))
                .map(c -> new Cuidado(c.getId(), c.getRevisao(), c.getDados())).toList();
    }

    private AlergenosDaDieta resposta(List<Cuidado> doAluno, Map<UUID, Comida> comidas) {
        List<String> alergias = doAluno.stream().map(c -> c.dados().codigo()).filter(Objects::nonNull).distinct().sorted()
                .map(Alergeno::rotulo).toList();
        List<String> semAlerta = doAluno.stream().filter(c -> CruzamentoDeAlergenos.semAlerta(c.dados()))
                .map(c -> c.dados().nomeDoAlimento() != null ? c.dados().nomeDoAlimento() : c.dados().oQue())
                .filter(Objects::nonNull).distinct().sorted().toList();
        List<AlimentoComAlergeno> achados = new ArrayList<>();
        for (Comida comida : comidas.values()) {
            List<Motivo> motivos = CruzamentoDeAlergenos.motivos(comida, doAluno, classificacao::de);
            if (!motivos.isEmpty()) {
                achados.add(new AlimentoComAlergeno(comida.id(), comida.nome(), rotulos(motivos, true), rotulos(motivos, false),
                        motivos.stream().anyMatch(Motivo::naoUsar)));
            }
        }
        return new AlergenosDaDieta(false, alergias, semAlerta, achados);
    }

    private static List<String> rotulos(List<Motivo> motivos, boolean peloNome) {
        return motivos.stream().filter(m -> m.peloNome() == peloNome).map(Motivo::rotulo).distinct().toList();
    }

    /** Os alimentos com estes ids: primeiro os da consultoria ({@code @TenantId}); o que faltar é do catálogo público. */
    private Map<UUID, Comida> comidas(Set<UUID> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        List<Alimento> daBiblioteca = alimentos.findAllById(ids);
        Set<UUID> faltam = new java.util.HashSet<>(ids);
        daBiblioteca.forEach(a -> faltam.remove(a.getId()));
        return comidas(catalogo.findAllById(faltam), daBiblioteca);
    }

    private static Map<UUID, Comida> comidas(List<CatalogoAlimento> doCatalogo, List<Alimento> daBiblioteca) {
        Map<UUID, Comida> saida = new LinkedHashMap<>();
        doCatalogo.forEach(c -> saida.put(c.getId(),
                new Comida(c.getId(), c.getNome(), FatoresDoAlimento.doCatalogo(c).grupo(), true)));
        // Criado ou importado pelo treinador não é do sistema: fica não conferido. Os suplementos padrão nascem MANUAL.
        daBiblioteca.forEach(a -> saida.put(a.getId(), new Comida(a.getId(), a.getNome(), a.getGrupo(),
                a.getOrigem() == Exercicio.Origem.CATALOGO
                        || (a.getTipo() == Alimento.Tipo.SUPLEMENTO && a.getOrigem() == Exercicio.Origem.MANUAL))));
        return saida;
    }

    private record Lugar(String caminho, UUID alimentoId, String nome) {
    }

    private static Set<UUID> ids(ConteudoDieta conteudo) {
        return lugares(conteudo).stream().map(Lugar::alimentoId).collect(Collectors.toSet());
    }

    /** Itens e substitutos com alimento, na raiz e nas variações, com o caminho no formato do {@code ValidadorDieta}. */
    private static List<Lugar> lugares(ConteudoDieta conteudo) {
        List<Lugar> saida = new ArrayList<>();
        refeicoes(saida, "refeicoes", conteudo.refeicoesOuVazio());
        for (int v = 0; v < conteudo.variacoes().size(); v++) {
            refeicoes(saida, "variacoes[" + v + "].refeicoes", conteudo.variacoes().get(v).refeicoesOuVazio());
        }
        return saida;
    }

    private static void refeicoes(List<Lugar> saida, String raiz, List<ConteudoDieta.Refeicao> refeicoes) {
        for (int r = 0; r < refeicoes.size(); r++) {
            var opcoes = refeicoes.get(r).opcoesOuVazio();
            for (int o = 0; o < opcoes.size(); o++) {
                var itens = opcoes.get(o).itensOuVazio();
                for (int i = 0; i < itens.size(); i++) {
                    var item = itens.get(i);
                    String caminho = raiz + "[" + r + "].opcoes[" + o + "].itens[" + i + "]";
                    if (item.alimentoId() != null) {
                        saida.add(new Lugar(caminho, item.alimentoId(), item.nome()));
                    }
                    for (int s = 0; s < item.substitutos().size(); s++) {
                        var troca = item.substitutos().get(s);
                        if (troca.alimentoId() != null) {
                            saida.add(new Lugar(caminho + ".substitutos[" + s + "]", troca.alimentoId(), troca.nome()));
                        }
                    }
                }
            }
        }
    }
}
