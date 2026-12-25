package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.AgenteAlteracao;
import br.com.treinos.api.agente.AgenteAlteracaoRepository;
import br.com.treinos.api.agente.PropostaDePlano;
import br.com.treinos.api.agente.PropostaDePlanoRepository;
import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.agente.metodo.MudancasDoPlano.Mudanca;
import br.com.treinos.api.agente.metodo.MudancasDoPlano.Tipo;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaVersaoRepository;
import br.com.treinos.api.planos.PlanoBase;
import br.com.treinos.api.planos.VersaoBase;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static br.com.treinos.api.agente.metodo.MudancasDoPlano.maisComum;

/**
 * As sugestões que saem de contas no servidor, sem provedor: o que se repete entre os alunos (a versão liberada do plano ativo de
 * cada um), o que a pessoa ajusta em vários alunos depois de aplicar uma proposta e o tipo de proposta que ela recusa. O texto é sempre montado aqui; de fora só entra o nome do exercício ou
 * do alimento da biblioteca.
 */
@Component
class ContagensDosPlanos {

    static final int ALUNOS_MINIMOS = 5;
    static final int PARTE_MINIMA_PERCENTUAL = 60;
    static final int REPETICOES_MINIMAS = 3;
    static final int EXERCICIOS_MAXIMOS = 5;
    static final Duration JANELA = Duration.ofDays(90);

    record Candidata(Secao secao, String texto, String motivo, AgenteSugestao.Origem origem) {
    }

    private static final Map<String, String> TECNICAS = Map.ofEntries(Map.entry("REST_PAUSE", "rest-pause"),
            Map.entry("CLUSTER", "cluster"), Map.entry("DROP_SET", "drop set"), Map.entry("MYO_REPS", "myo-reps"),
            Map.entry("PARTIAL_REPS", "repetições parciais"), Map.entry("FORCED_REPS", "repetições forçadas"),
            Map.entry("NEGATIVA", "negativa"), Map.entry("SUPER_SLOW", "super slow"), Map.entry("VINTE_E_UM", "21"),
            Map.entry("EMOM", "EMOM"), Map.entry("PIRAMIDE_CRESCENTE", "pirâmide crescente"),
            Map.entry("PIRAMIDE_DECRESCENTE", "pirâmide decrescente"), Map.entry("PIRAMIDE_TRUNCADA", "pirâmide truncada"),
            Map.entry("DUPLA_PROGRESSAO", "dupla progressão"), Map.entry("GVT", "GVT"), Map.entry("FST7", "FST-7"),
            Map.entry("ESPECIALIZACAO", "especialização"), Map.entry("SUPERSET", "superset"),
            Map.entry("AGONISTA_ANTAGONISTA", "agonista e antagonista"), Map.entry("TRI_SET", "tri-set"),
            Map.entry("GIANT_SET", "giant set"), Map.entry("CIRCUITO", "circuito"), Map.entry("PRE_EXAUSTAO", "pré-exaustão"),
            Map.entry("POS_EXAUSTAO", "pós-exaustão"));

    /** Recusada: conta só o tipo, e o combinado é não fazer aquilo sem pedido. */
    private static final Map<Tipo, String> RECUSAS = Map.ofEntries(
            Map.entry(Tipo.DESCANSO, "Manter o descanso do treino, a não ser que eu peça."),
            Map.entry(Tipo.SERIES, "Manter o número de séries, a não ser que eu peça."),
            Map.entry(Tipo.REPETICOES, "Manter a faixa de repetições, a não ser que eu peça."),
            Map.entry(Tipo.TECNICA, "Só incluir técnica nas séries quando eu pedir."),
            Map.entry(Tipo.SEM_TECNICA, "Só tirar técnica das séries quando eu pedir."),
            Map.entry(Tipo.TROCA_EXERCICIO, "Só trocar exercício quando eu pedir."),
            Map.entry(Tipo.NOVO_EXERCICIO, "Só acrescentar exercício quando eu pedir."),
            Map.entry(Tipo.SEM_EXERCICIO, "Só tirar exercício quando eu pedir."),
            Map.entry(Tipo.TROCA_ALIMENTO, "Só trocar alimento quando eu pedir."),
            Map.entry(Tipo.NOVO_ALIMENTO, "Só acrescentar alimento quando eu pedir."),
            Map.entry(Tipo.SEM_ALIMENTO, "Só tirar alimento quando eu pedir."),
            Map.entry(Tipo.QUANTIDADE, "Só mudar a quantidade dos alimentos quando eu pedir."));

    private final PlanoTreinoVersaoRepository versoesDeTreino;
    private final PlanoDietaVersaoRepository versoesDeDieta;
    private final PlanoTreinoRepository planosDeTreino;
    private final PlanoDietaRepository planosDeDieta;
    private final PropostaDePlanoRepository propostas;
    private final AgenteAlteracaoRepository alteracoes;
    private final ExercicioRepository exercicios;
    private final AlimentoRepository alimentos;
    private final JsonMapper json;

    ContagensDosPlanos(PlanoTreinoVersaoRepository versoesDeTreino, PlanoDietaVersaoRepository versoesDeDieta,
                       PlanoTreinoRepository planosDeTreino, PlanoDietaRepository planosDeDieta, PropostaDePlanoRepository propostas,
                       AgenteAlteracaoRepository alteracoes, ExercicioRepository exercicios, AlimentoRepository alimentos,
                       JsonMapper json) {
        this.versoesDeTreino = versoesDeTreino;
        this.versoesDeDieta = versoesDeDieta;
        this.planosDeTreino = planosDeTreino;
        this.planosDeDieta = planosDeDieta;
        this.propostas = propostas;
        this.alteracoes = alteracoes;
        this.exercicios = exercicios;
        this.alimentos = alimentos;
        this.json = json;
    }

    // shortcut: lê o plano ativo de todos os alunos a cada abertura da tela; guardar as contas quando isso pesar
    @Transactional(readOnly = true)
    public List<Candidata> calcular() {
        List<Candidata> r = new ArrayList<>();
        dosTreinos(r, versoesDeTreino.liberadasDosPlanosAtivos()); // um plano por aluno
        dasDietas(r, versoesDeDieta.liberadasDosPlanosAtivos());
        Instant desde = Instant.now().minus(JANELA);
        dosAjustes(r, desde);
        dasRecusas(r, desde);
        return r;
    }

    private void dosTreinos(List<Candidata> r, List<? extends VersaoBase> versoes) {
        List<Integer> porSessao = new ArrayList<>();
        List<Integer> series = new ArrayList<>();
        List<String> descansos = new ArrayList<>();
        List<Set<String>> tecnicas = new ArrayList<>();
        List<Set<String>> usados = new ArrayList<>();
        for (VersaoBase v : versoes) {
            List<JsonNode> sessoes = MudancasDoPlano.sessoes(json.readTree(v.getConteudo()));
            List<JsonNode> todos = sessoes.stream().flatMap(s -> s.path("exercicios").valueStream())
                    .filter(e -> !"CARDIO".equals(e.path("modalidade").asString(""))).toList();
            if (todos.isEmpty()) continue;
            add(porSessao, maisComum(sessoes.stream().map(s -> (int) s.path("exercicios").valueStream()
                    .filter(e -> !"CARDIO".equals(e.path("modalidade").asString(""))).count()).filter(n -> n > 0).toList()));
            add(series, maisComum(todos.stream().map(e -> e.path("series").size()).filter(n -> n > 0).toList()));
            add(descansos, maisComum(todos.stream().flatMap(e -> MudancasDoPlano.descansos(e.path("series")).stream()).toList()));
            Set<String> doPlano = new LinkedHashSet<>();
            todos.forEach(e -> doPlano.addAll(MudancasDoPlano.tecnicas(e.path("series"))));
            sessoes.forEach(s -> s.path("grupos").forEach(g -> add(doPlano, MudancasDoPlano.texto(g, "tecnica"))));
            tecnicas.add(doPlano);
            usados.add(todos.stream().map(e -> MudancasDoPlano.texto(e, "exercicioId")).filter(Objects::nonNull)
                    .collect(Collectors.toSet()));
        }
        padrao(r, porSessao, Secao.VOLUME,
                n -> n + (n == 1 ? " exercício" : " exercícios") + " por sessão de treino.");
        padrao(r, series, Secao.VOLUME, ContagensDosPlanos::seriesPorExercicio);
        padrao(r, descansos, Secao.DESCANSO, ContagensDosPlanos::descanso);
        frequentes(tecnicas).forEach((t, n) -> {
            if (TECNICAS.containsKey(t)) r.add(dosPlanos(Secao.TECNICAS, usa(TECNICAS.get(t)), n, tecnicas.size()));
        });
        Map<String, Integer> comuns = frequentes(usados);
        Map<String, String> nomes = nomes(true, comuns.keySet());
        comuns.entrySet().stream().filter(e -> nomes.containsKey(e.getKey()))
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).limit(EXERCICIOS_MAXIMOS)
                .forEach(e -> r.add(dosPlanos(Secao.EXERCICIOS, costumaUsar("o exercício", nomes.get(e.getKey())), e.getValue(),
                        usados.size())));
    }

    private void dasDietas(List<Candidata> r, List<? extends VersaoBase> versoes) {
        List<Integer> refeicoes = new ArrayList<>();
        for (VersaoBase v : versoes) {
            JsonNode c = json.readTree(v.getConteudo());
            int n = c.path("refeicoes").size();
            if (n == 0) {
                Integer comum = maisComum(c.path("variacoes").valueStream().map(x -> x.path("refeicoes").size()).toList());
                n = comum == null ? 0 : comum;
            }
            if (n > 0) refeicoes.add(n);
        }
        padrao(r, refeicoes, Secao.DIETA, n -> n + (n == 1 ? " refeição" : " refeições") + " por dia.");
    }

    /** O que a pessoa mudou depois de aplicar: do que a proposta deixou até a próxima aplicação (ou o rascunho de hoje). */
    private void dosAjustes(List<Candidata> r, Instant desde) {
        Map<UUID, List<AgenteAlteracao>> porPlano = alteracoes.findByCriadoEmAfterOrderByCriadoEmAsc(desde).stream()
                .collect(Collectors.groupingBy(AgenteAlteracao::getPlanoId, LinkedHashMap::new, Collectors.toList()));
        if (porPlano.isEmpty()) return;
        Map<UUID, PropostaDePlano> aplicadas = propostas.findByMensagemIdIn(porPlano.values().stream().flatMap(List::stream)
                .map(AgenteAlteracao::getMensagemId).toList()).stream()
                .collect(Collectors.toMap(PropostaDePlano::getMensagemId, p -> p));
        Map<Mudanca, Set<UUID>> emAlunos = new LinkedHashMap<>(); // três ajustes no mesmo aluno são gosto para ele, não método
        porPlano.forEach((planoId, lista) -> {
            for (int i = 0; i < lista.size(); i++) {
                AgenteAlteracao a = lista.get(i);
                PropostaDePlano p = aplicadas.get(a.getMensagemId());
                if (p == null || a.getDesfeitoEm() != null) continue;
                boolean treino = AgenteAlteracao.TREINO.equals(a.getTipo());
                Optional<String> depois = i + 1 < lista.size() ? Optional.of(lista.get(i + 1).getSnapshotAntes())
                        : (treino ? planosDeTreino.findById(planoId) : planosDeDieta.findById(planoId)).map(PlanoBase::getRascunho);
                depois.ifPresent(d -> MudancasDoPlano.entre(treino, json.readTree(p.getConteudoDepois()), json.readTree(d))
                        .stream().filter(m -> m.valor() != null)
                        .forEach(m -> emAlunos.computeIfAbsent(m, k -> new HashSet<>()).add(a.getAlunoId())));
            }
        });
        emAlunos.values().removeIf(a -> a.size() < REPETICOES_MINIMAS);
        Set<String> deExercicio = ids(emAlunos.keySet(), Tipo.TROCA_EXERCICIO, Tipo.NOVO_EXERCICIO, Tipo.SEM_EXERCICIO);
        Set<String> deAlimento = ids(emAlunos.keySet(), Tipo.TROCA_ALIMENTO, Tipo.NOVO_ALIMENTO, Tipo.SEM_ALIMENTO);
        Map<String, String> nomesDeExercicio = nomes(true, deExercicio);
        Map<String, String> nomesDeAlimento = nomes(false, deAlimento);
        emAlunos.forEach((m, alunos) -> {
            String motivo = "Você fez este ajuste em " + alunos.size() + " alunos depois de aplicar propostas do Over (últimos 90 dias).";
            Candidata c = switch (m.tipo()) {
                case SERIES -> ajuste(Secao.VOLUME, seriesPorExercicio(Integer.parseInt(m.valor())), motivo);
                case DESCANSO -> ajuste(Secao.DESCANSO, descanso(m.valor()), motivo);
                case REPETICOES -> ajuste(Secao.VOLUME, faixa(m.valor()), motivo);
                case TECNICA -> ajuste(Secao.TECNICAS, TECNICAS.containsKey(m.valor()) ? usa(TECNICAS.get(m.valor())) : null, motivo);
                case SEM_TECNICA -> ajuste(Secao.TECNICAS,
                        TECNICAS.containsKey(m.valor()) ? "Evitar a técnica " + TECNICAS.get(m.valor()) + "." : null, motivo);
                case TROCA_EXERCICIO, NOVO_EXERCICIO, SEM_EXERCICIO ->
                        ajuste(Secao.EXERCICIOS, daBiblioteca(m, "o exercício", nomesDeExercicio), motivo);
                case TROCA_ALIMENTO, NOVO_ALIMENTO, SEM_ALIMENTO ->
                        ajuste(Secao.DIETA, daBiblioteca(m, "o alimento", nomesDeAlimento), motivo);
                case QUANTIDADE -> ajuste(Secao.DIETA, null, motivo);
            };
            if (c.texto() != null) r.add(c);
        });
    }

    private void dasRecusas(List<Candidata> r, Instant desde) {
        Map<String, Integer> vezes = new LinkedHashMap<>();
        for (PropostaDePlano p : propostas.findBySituacaoAndDecididaEmAfter(PropostaDePlano.Situacao.RECUSADA, desde)) {
            json.readTree(p.getDiferencas()).path("tipos").forEach(t -> vezes.merge(t.asString(""), 1, Integer::sum));
        }
        RECUSAS.forEach((tipo, texto) -> {
            int n = vezes.getOrDefault(tipo.name(), 0);
            if (n < REPETICOES_MINIMAS) return;
            Secao secao = switch (tipo) {
                case DESCANSO -> Secao.DESCANSO;
                case SERIES, REPETICOES -> Secao.VOLUME;
                case TECNICA, SEM_TECNICA -> Secao.TECNICAS;
                case TROCA_EXERCICIO, NOVO_EXERCICIO, SEM_EXERCICIO -> Secao.EXERCICIOS;
                case TROCA_ALIMENTO, NOVO_ALIMENTO, SEM_ALIMENTO, QUANTIDADE -> Secao.DIETA;
            };
            r.add(new Candidata(secao, texto, "Você recusou " + n + " propostas com este tipo de mudança nos últimos 90 dias.",
                    AgenteSugestao.Origem.RECUSA));
        });
    }

    private static <T> void add(Collection<T> destino, T valor) {
        if (valor != null) destino.add(valor);
    }

    /** O valor mais comum entre os planos, quando há planos bastantes e ele é a maioria pedida. */
    private static <T> void padrao(List<Candidata> r, List<T> porPlano, Secao secao,
                                   java.util.function.Function<T, String> texto) {
        T comum = maisComum(porPlano);
        if (comum == null) return;
        int n = (int) porPlano.stream().filter(comum::equals).count();
        if (basta(n, porPlano.size())) r.add(dosPlanos(secao, texto.apply(comum), n, porPlano.size()));
    }

    /** O que aparece em planos bastantes, com em quantos. */
    private static Map<String, Integer> frequentes(List<Set<String>> porPlano) {
        Map<String, Integer> n = new LinkedHashMap<>();
        porPlano.forEach(p -> p.forEach(v -> n.merge(v, 1, Integer::sum)));
        n.values().removeIf(x -> !basta(x, porPlano.size()));
        return n;
    }

    private static boolean basta(int com, int total) {
        return total >= ALUNOS_MINIMOS && com * 100 >= total * PARTE_MINIMA_PERCENTUAL;
    }

    private static Candidata dosPlanos(Secao secao, String texto, int com, int total) {
        return new Candidata(secao, texto, "Visto em " + com + " de " + total + " alunos.", AgenteSugestao.Origem.PLANOS);
    }

    private static Candidata ajuste(Secao secao, String texto, String motivo) {
        return new Candidata(secao, texto, motivo, AgenteSugestao.Origem.AJUSTE);
    }

    private static String seriesPorExercicio(int n) {
        return n + (n == 1 ? " série" : " séries") + " por exercício.";
    }

    private static String descanso(String segundos) {
        return "Descanso de " + segundos + " segundos entre as séries.";
    }

    private static String faixa(String minMax) {
        String[] f = minMax.split("-");
        return f[0].equals(f[1]) ? "Séries de " + f[0] + " repetições." : "Faixa de " + f[0] + " a " + f[1] + " repetições.";
    }

    private static String usa(String tecnica) {
        return "Uso a técnica " + tecnica + ".";
    }

    private static String costumaUsar(String coisa, String nome) {
        return "Costumo usar " + coisa + " " + nome + ".";
    }

    /** Nulo = o item saiu da biblioteca: sem nome, sem sugestão. */
    private static String daBiblioteca(Mudanca m, String coisa, Map<String, String> nomes) {
        String[] ids = m.valor().split(">");
        if (!java.util.Arrays.stream(ids).allMatch(nomes::containsKey)) return null;
        return switch (m.tipo()) {
            case NOVO_EXERCICIO, NOVO_ALIMENTO -> costumaUsar(coisa, nomes.get(ids[0]));
            case SEM_EXERCICIO, SEM_ALIMENTO -> "Evitar " + coisa + " " + nomes.get(ids[0]) + ".";
            default -> "Prefiro " + coisa + " " + nomes.get(ids[1]) + " no lugar de " + nomes.get(ids[0]) + ".";
        };
    }

    private static Set<String> ids(Set<Mudanca> mudancas, Tipo... tipos) {
        Set<Tipo> quais = Set.of(tipos);
        return mudancas.stream().filter(m -> quais.contains(m.tipo())).flatMap(m -> java.util.Arrays.stream(m.valor().split(">")))
                .collect(Collectors.toSet());
    }

    /** Só o que é da biblioteca da consultoria tem nome aqui: item escrito à mão no plano fica de fora. */
    private Map<String, String> nomes(boolean deExercicio, Set<String> ids) {
        List<UUID> uuids = ids.stream().map(UUID::fromString).toList();
        return deExercicio
                ? exercicios.findAllById(uuids).stream().collect(Collectors.toMap(e -> e.getId().toString(), Exercicio::getNome))
                : alimentos.findAllById(uuids).stream().collect(Collectors.toMap(a -> a.getId().toString(), Alimento::getNome));
    }
}
