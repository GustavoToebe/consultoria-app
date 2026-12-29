package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.Diferenca;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.StringJoiner;

/**
 * Antes e depois de uma prévia, em texto para a pessoa, um bloco por sessão, exercício, alimento, orientação e água. O bloco leva
 * TODOS os campos do nó (menos identificadores), então nada do que muda num deles fica de fora; campo sem rótulo sai pelo nome.
 * Título ou uid repetido não some: cada ocorrência é um bloco.
 */
final class DiferencasDoPlano {

    /** {@code marca}: o que identifica o conteúdo do nó além do texto (trocar por outro de mesmo nome também é mudança). */
    private record Bloco(String onde, String texto, String marca) {
    }

    private static final Set<String> FORA = Set.of("uid", "exercicioId", "alimentoId", "grupoUid");

    private static final Map<String, String> ROTULOS = Map.ofEntries(Map.entry("nome", "Nome"), Map.entry("observacao", "Observação"),
            Map.entry("tipo", "Tipo"), Map.entry("repsMin", "Repetições mín."), Map.entry("repsMax", "Repetições máx."),
            Map.entry("descansoSegundos", "Descanso (s)"), Map.entry("series", "Séries"), Map.entry("quantidade", "Quantidade"),
            Map.entry("unidade", "Unidade"), Map.entry("kcal", "kcal"), Map.entry("proteina", "Proteína (g)"),
            Map.entry("carboidrato", "Carboidrato (g)"), Map.entry("gordura", "Gordura (g)"), Map.entry("fibra", "Fibra (g)"),
            Map.entry("substitutos", "Substitutos"), Map.entry("alternativas", "Alternativas"), Map.entry("equipamento", "Equipamento"),
            Map.entry("carga", "Carga"), Map.entry("esforco", "Esforço"), Map.entry("tecnica", "Técnica"),
            Map.entry("progressao", "Progressão"), Map.entry("cadencia", "Cadência"), Map.entry("isometriaSegundos", "Isometria (s)"),
            Map.entry("amrap", "Máximo de repetições"), Map.entry("medidaCaseira", "Medida caseira"),
            Map.entry("medidaCaseiraQtd", "Quantidade da medida"), Map.entry("grupo", "Grupo"), Map.entry("nomeBiblioteca", "Nome na biblioteca"),
            Map.entry("fatorCorrecao", "Fator de correção"), Map.entry("fatorCoccao", "Fator de cocção"),
            Map.entry("diaSemana", "Dia da semana"), Map.entry("cardio", "Cardio"), Map.entry("modo", "Modo"), Map.entry("valor", "Valor"),
            Map.entry("titulo", "Título"), Map.entry("texto", "Texto"), Map.entry("modalidade", "Modalidade"), Map.entry("videoUrl", "Vídeo"),
            Map.entry("manual", "Item manual"),
            Map.entry("perfilDeResistencia", "Perfil de resistência"), Map.entry("divisao", "Divisão do peso"),
            Map.entry("percentual", "Percentual"), Map.entry("alavanca", "Posição da alavanca"), Map.entry("recado", "Recado para o aluno"));

    private DiferencasDoPlano() {
    }

    static List<Diferenca> treino(JsonNode antes, JsonNode depois) {
        return entre(blocosDoTreino(antes), blocosDoTreino(depois));
    }

    static List<Diferenca> dieta(JsonNode antes, JsonNode depois) {
        return entre(blocosDaDieta(antes), blocosDaDieta(depois));
    }

    /** Há mudança no conteúdo? Campo nulo, lista vazia e texto em branco não contam. */
    static boolean mudou(JsonNode antes, JsonNode depois) {
        return !semVazios(antes).equals(semVazios(depois));
    }

    private static JsonNode semVazios(JsonNode v) {
        if (v.isObject()) {
            ObjectNode o = JsonNodeFactory.instance.objectNode();
            for (var campo : v.properties()) {
                if (!vazio(campo.getValue())) o.set(campo.getKey(), semVazios(campo.getValue()));
            }
            return o;
        }
        if (v.isArray()) {
            ArrayNode a = JsonNodeFactory.instance.arrayNode();
            v.forEach(x -> a.add(semVazios(x)));
            return a;
        }
        return v;
    }

    /** A n-ésima ocorrência da mesma chave ganha a sua: a seguinte não sobrescreve a anterior. */
    private static void por(Map<String, Bloco> r, String chave, Bloco bloco) {
        String livre = chave;
        for (int n = 2; r.containsKey(livre); n++) livre = chave + "#" + n;
        r.put(livre, bloco);
    }

    private static List<Diferenca> entre(Map<String, Bloco> antes, Map<String, Bloco> depois) {
        Set<String> chaves = new LinkedHashSet<>(antes.keySet());
        chaves.addAll(depois.keySet());
        List<Diferenca> r = new ArrayList<>();
        for (String c : chaves) {
            Bloco a = antes.get(c);
            Bloco d = depois.get(c);
            if (a != null && d != null && a.texto().equals(d.texto()) && a.marca().equals(d.marca())) continue;
            r.add(new Diferenca(d != null ? d.onde() : a.onde(), a == null ? null : a.texto(), d == null ? null : d.texto()));
        }
        return r;
    }

    private static Map<String, Bloco> blocosDoTreino(JsonNode raiz) {
        Map<String, Bloco> r = new LinkedHashMap<>();
        sessoes(r, "", raiz.path("sessoes"));
        int semana = 0;
        for (JsonNode s : raiz.path("semanas")) sessoes(r, "Semana " + (++semana) + " · ", s.path("sessoes"));
        return r;
    }

    private static void sessoes(Map<String, Bloco> r, String prefixo, JsonNode sessoes) {
        for (JsonNode s : sessoes) {
            String onde = prefixo + s.path("nome").asText("Sessão");
            por(r, "s:" + s.path("uid").asText(""), new Bloco(onde, texto(s, Set.of("exercicios", "grupos")), ""));
            for (JsonNode e : s.path("exercicios")) {
                por(r, "e:" + e.path("uid").asText(""), new Bloco(onde + " · " + e.path("nome").asText("Exercício"),
                        texto(e, Set.of()), e.path("exercicioId").asText("")));
            }
        }
    }

    private static Map<String, Bloco> blocosDaDieta(JsonNode raiz) {
        Map<String, Bloco> r = new LinkedHashMap<>();
        refeicoes(r, "", raiz.path("refeicoes"));
        for (JsonNode v : raiz.path("variacoes")) refeicoes(r, v.path("rotulo").asText("Variação") + " · ", v.path("refeicoes"));
        for (JsonNode o : raiz.path("orientacoes")) {
            String titulo = o.path("titulo").asText("");
            por(r, "o:" + titulo, new Bloco("Orientação · " + titulo, o.path("texto").asText(""), ""));
        }
        if (raiz.path("aguaLitros").isNumber()) {
            r.put("agua", new Bloco("Água por dia",
                    raiz.path("aguaLitros").decimalValue().stripTrailingZeros().toPlainString().replace('.', ',') + " L", ""));
        }
        return r;
    }

    private static void refeicoes(Map<String, Bloco> r, String prefixo, JsonNode refeicoes) {
        for (JsonNode refeicao : refeicoes) {
            String onde = prefixo + refeicao.path("nome").asText("Refeição");
            int opcao = 0;
            for (JsonNode o : refeicao.path("opcoes")) {
                String daOpcao = refeicao.path("opcoes").size() > 1 ? onde + " · Opção " + o.path("rotulo").asText(String.valueOf(++opcao)) : onde;
                for (JsonNode i : o.path("itens")) {
                    por(r, "i:" + i.path("uid").asText(""), new Bloco(daOpcao + " · " + i.path("nome").asText("Alimento"),
                            texto(i, Set.of()), i.path("alimentoId").asText("")));
                }
            }
        }
    }

    /** Uma linha por campo preenchido; listas de objetos numeradas, uma por linha. */
    private static String texto(JsonNode no, Set<String> menos) {
        StringJoiner linhas = new StringJoiner("\n");
        for (var campo : no.properties()) {
            if (FORA.contains(campo.getKey()) || menos.contains(campo.getKey())) continue;
            JsonNode v = campo.getValue();
            if (vazio(v)) continue;
            String rotulo = ROTULOS.getOrDefault(campo.getKey(), campo.getKey());
            if (v.isArray()) {
                linhas.add(rotulo + ":");
                int n = 0;
                for (JsonNode item : v) linhas.add("  " + (++n) + ". " + emLinha(item));
            } else {
                linhas.add(rotulo + ": " + emLinha(v));
            }
        }
        return linhas.toString();
    }

    private static String emLinha(JsonNode v) {
        if (v.isBoolean()) return v.asBoolean() ? "sim" : "não";
        if (v.isNumber()) return v.decimalValue().stripTrailingZeros().toPlainString().replace('.', ',');
        if (v.isArray()) {
            StringJoiner j = new StringJoiner("; ");
            v.forEach(x -> j.add(emLinha(x)));
            return j.toString();
        }
        if (!v.isObject()) return v.asText("");
        StringJoiner j = new StringJoiner(" · ");
        for (var campo : v.properties()) {
            if (FORA.contains(campo.getKey()) || vazio(campo.getValue())) continue;
            j.add(ROTULOS.getOrDefault(campo.getKey(), campo.getKey()) + " " + emLinha(campo.getValue()));
        }
        return j.toString();
    }

    private static boolean vazio(JsonNode v) {
        return v.isNull() || ((v.isArray() || v.isObject()) && v.isEmpty()) || (v.isString() && v.asText("").isBlank());
    }
}
