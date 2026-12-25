package br.com.treinos.api.agente.metodo;

import tools.jackson.databind.JsonNode;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * O que mudou entre dois conteúdos de plano, só em tipo e valor de trabalho (séries, descanso, técnica, id da biblioteca): nunca
 * texto do plano, carga nem quantidade, que são do aluno. {@code valor} nulo = a mudança conta pelo tipo, mas não vira sugestão.
 */
public final class MudancasDoPlano {

    public enum Tipo {
        DESCANSO, SERIES, REPETICOES, TECNICA, SEM_TECNICA, TROCA_EXERCICIO, NOVO_EXERCICIO, SEM_EXERCICIO, TROCA_ALIMENTO,
        NOVO_ALIMENTO, SEM_ALIMENTO, QUANTIDADE
    }

    public record Mudanca(Tipo tipo, String valor) {
    }

    private MudancasDoPlano() {
    }

    /** Os tipos de uma proposta, guardados com ela para contar as recusadas (o "antes" não fica guardado). */
    public static List<String> tipos(boolean treino, JsonNode antes, JsonNode depois) {
        return entre(treino, antes, depois).stream().map(m -> m.tipo().name()).distinct().toList();
    }

    public static Set<Mudanca> entre(boolean treino, JsonNode antes, JsonNode depois) {
        Set<Mudanca> r = new LinkedHashSet<>();
        Map<String, JsonNode> a = treino ? exercicios(antes) : itens(antes);
        Map<String, JsonNode> d = treino ? exercicios(depois) : itens(depois);
        String id = treino ? "exercicioId" : "alimentoId";
        a.forEach((uid, x) -> {
            if (!d.containsKey(uid)) r.add(new Mudanca(treino ? Tipo.SEM_EXERCICIO : Tipo.SEM_ALIMENTO, texto(x, id)));
        });
        d.forEach((uid, y) -> {
            JsonNode x = a.get(uid);
            if (x == null) {
                r.add(new Mudanca(treino ? Tipo.NOVO_EXERCICIO : Tipo.NOVO_ALIMENTO, texto(y, id)));
                return;
            }
            String de = texto(x, id);
            String para = texto(y, id);
            if (!Objects.equals(de, para)) {
                r.add(new Mudanca(treino ? Tipo.TROCA_EXERCICIO : Tipo.TROCA_ALIMENTO,
                        de == null || para == null ? null : de + ">" + para));
            }
            if (treino) series(r, x, y);
            else if (x.path("quantidade").decimalValue(java.math.BigDecimal.ZERO)
                    .compareTo(y.path("quantidade").decimalValue(java.math.BigDecimal.ZERO)) != 0) {
                r.add(new Mudanca(Tipo.QUANTIDADE, null));
            }
        });
        return r;
    }

    private static void series(Set<Mudanca> r, JsonNode x, JsonNode y) {
        if ("CARDIO".equals(y.path("modalidade").asString(""))) return;
        JsonNode a = x.path("series");
        JsonNode d = y.path("series");
        if (a.size() != d.size()) r.add(new Mudanca(Tipo.SERIES, String.valueOf(d.size())));
        if (!descansos(a).equals(descansos(d))) r.add(new Mudanca(Tipo.DESCANSO, maisComum(descansos(d))));
        if (!faixas(a).equals(faixas(d))) r.add(new Mudanca(Tipo.REPETICOES, maisComum(faixas(d))));
        Set<String> antes = tecnicas(a);
        Set<String> depois = tecnicas(d);
        depois.stream().filter(t -> !antes.contains(t)).forEach(t -> r.add(new Mudanca(Tipo.TECNICA, t)));
        antes.stream().filter(t -> !depois.contains(t)).forEach(t -> r.add(new Mudanca(Tipo.SEM_TECNICA, t)));
    }

    static List<String> descansos(JsonNode series) {
        return series.valueStream().filter(s -> s.path("descansoSegundos").asInt(0) > 0)
                .map(s -> String.valueOf(s.path("descansoSegundos").asInt(0))).toList();
    }

    private static List<String> faixas(JsonNode series) {
        return series.valueStream().filter(s -> s.path("repsMin").asInt(0) > 0 && s.path("repsMax").asInt(0) > 0)
                .map(s -> s.path("repsMin").asInt(0) + "-" + s.path("repsMax").asInt(0)).toList();
    }

    static Set<String> tecnicas(JsonNode series) {
        return series.valueStream().map(s -> s.path("tecnica").path("tipo").asString("")).filter(t -> !t.isEmpty())
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    /** O valor que mais aparece; empate fica com o primeiro. Nulo = lista vazia. */
    static <T> T maisComum(List<T> valores) {
        Map<T, Integer> n = new LinkedHashMap<>();
        valores.forEach(v -> n.merge(v, 1, Integer::sum));
        return n.entrySet().stream().reduce((a, b) -> b.getValue() > a.getValue() ? b : a).map(Map.Entry::getKey).orElse(null);
    }

    /** Todas as sessões, com ou sem semanas. */
    static List<JsonNode> sessoes(JsonNode treino) {
        var soltas = treino.path("sessoes").valueStream();
        var porSemana = treino.path("semanas").valueStream().flatMap(s -> s.path("sessoes").valueStream());
        return java.util.stream.Stream.concat(soltas, porSemana).toList();
    }

    private static Map<String, JsonNode> exercicios(JsonNode treino) {
        Map<String, JsonNode> r = new LinkedHashMap<>();
        sessoes(treino).forEach(s -> s.path("exercicios").forEach(e -> r.put(e.path("uid").asString(""), e)));
        return r;
    }

    private static Map<String, JsonNode> itens(JsonNode dieta) {
        Map<String, JsonNode> r = new LinkedHashMap<>();
        var refeicoes = java.util.stream.Stream.concat(dieta.path("refeicoes").valueStream(),
                dieta.path("variacoes").valueStream().flatMap(v -> v.path("refeicoes").valueStream()));
        refeicoes.forEach(f -> f.path("opcoes").forEach(o -> o.path("itens").forEach(i -> r.put(i.path("uid").asString(""), i))));
        return r;
    }

    static String texto(JsonNode no, String campo) {
        String t = no.path(campo).asString("");
        return t.isEmpty() ? null : t;
    }
}
