package br.com.treinos.api.cuidados;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.CatalogoAlimento;
import br.com.treinos.api.biblioteca.CatalogoAlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.FatoresDoAlimento;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Comida;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Cuidado;
import br.com.treinos.api.cuidados.CruzamentoDeAlergenos.Motivo;
import br.com.treinos.api.cuidados.CuidadoDtos.AlergenosDaDieta;
import br.com.treinos.api.cuidados.CuidadoDtos.AlimentoComAlergeno;
import br.com.treinos.api.cuidados.CuidadoDtos.GrupoComCuidado;
import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaVersaoRepository;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Alertas de alérgeno na dieta: o que o aluno não pode comer, calculado na hora (nada é gravado dentro do plano). Número fixo
 * de consultas, qualquer que seja o tamanho do plano (o corte sem dado sensível lê cada plano de dieta do aluno). Chave {@code TREINOS_CUIDADOS_ALERTAS}, ligada por padrão: desligada,
 * nenhum aviso e nenhuma confirmação. Dado de saúde: nada vai a log, auditoria nem mensagem de erro.
 */
@Service
public class AlertasDaDietaService {

    /**
     * Um lugar do conteúdo (item, substituto ou suplemento) que a publicação ainda precisa confirmar. {@code onde} é a
     * posição para ler ("Refeição 1, item 2"), sem nome de alimento nem alérgeno.
     */
    public record Pendencia(String caminho, String onde, UUID alimentoId, UUID cuidadoId, int revisao) {
    }

    private final boolean ligados;
    private final CuidadoSaudeRepository cuidados;
    private final CuidadoDispensaRepository dispensas;
    private final AlunoRepository alunos;
    private final AlimentoRepository alimentos;
    private final CatalogoAlimentoRepository catalogo;
    private final ClassificacaoDeAlergenos classificacao;
    private final PlanoDietaRepository planos;
    private final PlanoDietaVersaoRepository versoes;
    private final OrientacaoDeCuidadoRepository orientacoes;
    private final JsonMapper json;

    public AlertasDaDietaService(@Value("${treinos.cuidados.alertas:true}") boolean ligados, CuidadoSaudeRepository cuidados,
                                 CuidadoDispensaRepository dispensas, AlunoRepository alunos, AlimentoRepository alimentos,
                                 CatalogoAlimentoRepository catalogo, ClassificacaoDeAlergenos classificacao,
                                 PlanoDietaRepository planos, PlanoDietaVersaoRepository versoes, JsonMapper json,
                                 OrientacaoDeCuidadoRepository orientacoes) {
        this.orientacoes = orientacoes;
        this.planos = planos;
        this.versoes = versoes;
        this.json = json;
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
     * rascunho ainda não salvo. Sem {@code veSaude} vai só quais ids dos planos de dieta do aluno têm restrição, sem nome
     * nem motivo: a lista da biblioteca inteira diria qual é a alergia. Deduzir pelos itens marcados da própria dieta é
     * aceito (D7).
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
        if (veSaude) {
            return resposta(doAluno, comidas(catalogo.findAll(), alimentos.findAll()));
        }
        return resposta(doAluno, comidas(idsDosPlanos(alunoId))).semMotivo();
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
        List<Lugar> lugares = lugares(conteudo);
        Map<UUID, Comida> comidas = new HashMap<>(comidas(ids(lugares)));
        // Escrito à mão não tem alimento: cruza só pelo grupo, com um id derivado do texto (o que fica em cuidado_dispensa).
        lugares.stream().filter(l -> l.grupoManual() != null).forEach(l -> comidas.put(l.alimentoId(),
                new Comida(l.alimentoId(), null, l.grupoManual(), false)));
        List<Pendencia> saida = new ArrayList<>();
        for (Lugar l : lugares) {
            Comida comida = comidas.get(l.alimentoId());
            if (comida == null) {
                continue;
            }
            for (Motivo m : CruzamentoDeAlergenos.motivos(comida, doAluno, classificacao::de)) {
                boolean vale = !m.peloNome() || (l.suplemento() ? CruzamentoDeAlergenos.mesmoSuplemento(l.nome(), comida.nome())
                        : CruzamentoDeAlergenos.mesmoNome(l.nome(), comida.nome()));
                if (vale && !mantidos.contains(chave(m.cuidadoId(), m.revisao(), comida.id()))) {
                    saida.add(new Pendencia(l.caminho(), l.onde(), comida.id(), m.cuidadoId(), m.revisao()));
                }
            }
        }
        return saida;
    }

    /**
     * Resumo do que o treinador precisa ter visto para confirmar (cuidado, revisão e alimento; sem plano nem posição, que
     * mudam entre duas tentativas de copiar a pasta). Nulo sem pendência.
     */
    public static String assinatura(List<Pendencia> pendencias) {
        if (pendencias.isEmpty()) {
            return null;
        }
        String vistas = pendencias.stream().map(p -> chave(p.cuidadoId(), p.revisao(), p.alimentoId())).distinct().sorted()
                .collect(Collectors.joining(","));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(vistas.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * O treinador confirmou e publicou: fica registrado quem manteve o quê. Na mesma transação da publicação. {@code vista}
     * é a assinatura confirmada: se um cuidado mudou no meio, nada é registrado nem publicado.
     */
    @Transactional
    public void registrarMantidos(UUID alunoId, UUID planoId, ConteudoDieta conteudo, String vista, UUID usuarioId) {
        List<Pendencia> pendencias = pendentes(alunoId, planoId, conteudo);
        if (!pendencias.isEmpty() && !assinatura(pendencias).equals(vista)) {
            throw new ConflictException("Os cuidados do aluno mudaram. Publique de novo e confira os avisos.", "CONFLITO_EDICAO");
        }
        pendencias.stream()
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
        // O nível do aluno vence o padrão da orientação da consultoria; sem os dois, vale o de alergia e intolerância.
        Orientacoes daConsultoria = new Orientacoes(orientacoes.findAll());
        return cuidados.doAluno(alunoId).stream()
                .map(c -> new Cuidado(c.getId(), c.getRevisao(), c.getDados().comNivel(daConsultoria.nivel(c.getDados()))))
                .filter(c -> CruzamentoDeAlergenos.entra(c.dados())).toList();
    }

    private AlergenosDaDieta resposta(List<Cuidado> doAluno, Map<UUID, Comida> comidas) {
        // Os alérgenos primeiro; depois os alimentos e grupos escolhidos, que nos outros itens viram "Não conferido".
        List<String> alergias = Stream.concat(
                doAluno.stream().map(c -> c.dados().codigo()).filter(Objects::nonNull).distinct().sorted().map(Alergeno::rotulo),
                doAluno.stream().map(Cuidado::dados)
                        .filter(d -> d.codigo() == null && !CruzamentoDeAlergenos.semAlerta(d))
                        .map(CruzamentoDeAlergenos::rotulo).filter(Objects::nonNull).sorted())
                .distinct().toList();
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
        List<GrupoComCuidado> grupos = doAluno.stream().map(Cuidado::dados).filter(d -> d.grupoDoAlimento() != null)
                .map(d -> new GrupoComCuidado(d.grupoDoAlimento(), CruzamentoDeAlergenos.naoUsar(d))).distinct().toList();
        return new AlergenosDaDieta(false, alergias, semAlerta, achados, grupos);
    }

    /** Os alimentos dos planos de dieta do aluno: rascunhos e versões publicadas. */
    private Set<UUID> idsDosPlanos(UUID alunoId) {
        Set<UUID> saida = new HashSet<>();
        for (var plano : planos.findByAlunoIdOrderByCriadoEmDesc(alunoId)) {
            saida.addAll(ids(ler(plano.getRascunho())));
            versoes.findByPlanoIdOrderByNumeroAsc(plano.getId()).forEach(v -> saida.addAll(ids(ler(v.getConteudo()))));
        }
        return saida;
    }

    private ConteudoDieta ler(String conteudo) {
        return json.readValue(conteudo, ConteudoDieta.class);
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
        Set<UUID> faltam = new HashSet<>(ids);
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

    /** {@code grupoManual}: preenchido no item escrito à mão que tem grupo ({@code alimentoId} é então derivado do texto). */
    private record Lugar(String caminho, String onde, UUID alimentoId, String nome, String grupoManual, boolean suplemento) {
    }

    private static Set<UUID> ids(ConteudoDieta conteudo) {
        return ids(lugares(conteudo));
    }

    /** Só os ids que existem no banco (o derivado do item escrito à mão fica de fora). */
    private static Set<UUID> ids(List<Lugar> lugares) {
        return lugares.stream().filter(l -> l.grupoManual() == null).map(Lugar::alimentoId).collect(Collectors.toSet());
    }

    /** Itens, substitutos (raiz e variações) e suplementos com alimento, com o caminho no formato do {@code ValidadorDieta}. */
    private static List<Lugar> lugares(ConteudoDieta conteudo) {
        List<Lugar> saida = new ArrayList<>();
        refeicoes(saida, "refeicoes", "", conteudo.refeicoesOuVazio());
        for (int v = 0; v < conteudo.variacoes().size(); v++) {
            refeicoes(saida, "variacoes[" + v + "].refeicoes", "Variação " + (v + 1) + ", ",
                    conteudo.variacoes().get(v).refeicoesOuVazio());
        }
        var suplementos = conteudo.suplementacaoOuVazio();
        for (int s = 0; s < suplementos.size(); s++) {
            var suplemento = suplementos.get(s);
            if (suplemento.alimentoId() != null) {
                saida.add(new Lugar("suplementacao[" + s + "]", "Suplemento " + (s + 1), suplemento.alimentoId(), suplemento.nome(),
                        null, true));
            }
        }
        return saida;
    }

    private static void refeicoes(List<Lugar> saida, String raiz, String prefixo, List<ConteudoDieta.Refeicao> refeicoes) {
        for (int r = 0; r < refeicoes.size(); r++) {
            var opcoes = refeicoes.get(r).opcoesOuVazio();
            for (int o = 0; o < opcoes.size(); o++) {
                var itens = opcoes.get(o).itensOuVazio();
                for (int i = 0; i < itens.size(); i++) {
                    var item = itens.get(i);
                    String caminho = raiz + "[" + r + "].opcoes[" + o + "].itens[" + i + "]";
                    String onde = prefixo + "Refeição " + (r + 1) + (opcoes.size() > 1 ? ", opção " + (o + 1) : "") + ", item " + (i + 1);
                    if (item.alimentoId() != null) {
                        saida.add(new Lugar(caminho, onde, item.alimentoId(), item.nome(), null, false));
                    } else if (GrupoDoAlimento.normalizar(item.grupo()) != null) {
                        String grupo = GrupoDoAlimento.normalizar(item.grupo());
                        String texto = "manual:" + (item.nome() == null ? "" : CruzamentoDeAlergenos.chave(item.nome())) + "|" + grupo;
                        saida.add(new Lugar(caminho, onde, UUID.nameUUIDFromBytes(texto.getBytes(StandardCharsets.UTF_8)), item.nome(),
                                grupo, false));
                    }
                    for (int s = 0; s < item.substitutos().size(); s++) {
                        var troca = item.substitutos().get(s);
                        if (troca.alimentoId() != null) {
                            saida.add(new Lugar(caminho + ".substitutos[" + s + "]", onde + ", substituto " + (s + 1), troca.alimentoId(),
                                    troca.nome(), null, false));
                        }
                    }
                }
            }
        }
    }
}
