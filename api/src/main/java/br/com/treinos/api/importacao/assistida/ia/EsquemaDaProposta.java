package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.treino.ConteudoTreino;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * JSON Schema do formato pedido à IA (o mesmo de {@link DecodificadorDaProposta#FORMATO_DA_RESPOSTA}): é o
 * {@code responseSchema} do Gemini. O Claude <b>não</b> o recebe: como saída estruturada ele estoura o limite da
 * gramática do provedor (HTTP 400), então o Claude lê o formato só do prompt. Só tipos, enums e {@code required}:
 * faixas e tetos continuam no decodificador, que é quem decide o que entra. Campo opcional ausente = nulo.
 */
final class EsquemaDaProposta {

    private EsquemaDaProposta() {
    }

    static Map<String, Object> esquema() {
        return esquema(null);
    }

    static Map<String, Object> esquema(br.com.treinos.api.leitura.Alvo alvo) {
        if (alvo == br.com.treinos.api.leitura.Alvo.MOBILIDADE) {
            Map<String, Object> item = objeto(campos("nome", texto(), "prescricao", anulavel("string"),
                    "observacao", anulavel("string"), "videoUrl", anulavel("string")), "nome");
            Map<String, Object> secao = objeto(campos("titulo", anulavel("string"), "itens", lista(item)), "itens");
            return objeto(campos("mobilidade", objeto(campos("secoes", lista(secao)), "secoes")), "mobilidade");
        }
        Map<String, Object> peso = objeto(campos(
                "data", texto(), "kg", numero(), "observacao", anulavel("string")), "data", "kg");

        Map<String, Object> serie = objeto(campos(
                "quantidade", inteiro(), "tipo", anulavel("string"),
                "repsMin", anulavel("integer"), "repsMax", anulavel("integer"), "amrap", anulavel("boolean"),
                "rir", anulavel("integer"), "rpe", anulavel("number"),
                "percentualMin", anulavel("number"), "percentualMax", anulavel("number"),
                "descansoSegundos", anulavel("integer"),
                "tecnica", enumAnulavel("REST_PAUSE", "CLUSTER", "DROP_SET"),
                "pausas", anulavel("integer"), "blocos", Map.of("type", List.of("array", "null"), "items", inteiro()),
                "quedas", anulavel("integer"), "reducaoPercentual", anulavel("integer"),
                "pausaSegundos", anulavel("integer")), "quantidade");
        Map<String, Object> grupoDeExercicios = Map.of("type", List.of("object", "null"), "properties", campos(
                "tipo", enumAnulavel(ConteudoTreino.TECNICAS_DE_GRUPO.toArray(String[]::new)), "id", inteiro(),
                "voltas", anulavel("integer")), "required", List.of("tipo", "id"));
        Map<String, Object> exercicio = objeto(campos(
                "nome", texto(), "observacao", anulavel("string"), "cadencia", anulavel("string"),
                "isometriaSegundos", anulavel("integer"), "grupo", grupoDeExercicios, "series", lista(serie)), "nome", "series");
        Map<String, Object> sessao = objeto(campos(
                "nome", texto(), "diaSemana", Map.of("enum", java.util.Arrays.asList(1, 2, 3, 4, 5, 6, 7, null)),
                "exercicios", lista(exercicio)), "nome", "exercicios");
        Map<String, Object> treino = Map.of("type", List.of("object", "null"),
                "properties", Map.of("sessoes", lista(sessao)), "required", List.of("sessoes"));

        Map<String, Object> item = objeto(campos(
                "nome", texto(), "quantidade", anulavel("number"), "unidade", anulavel("string")), "nome");
        Map<String, Object> opcao = objeto(campos("itens", lista(item)), "itens");
        Map<String, Object> refeicao = objeto(campos(
                "nome", texto(), "horario", anulavel("string"), "modoDePreparo", anulavel("string"),
                "opcoes", lista(opcao)), "nome", "opcoes");
        Map<String, Object> suplemento = objeto(campos(
                "nome", texto(), "dose", anulavel("string"), "horario", anulavel("string"),
                "observacao", anulavel("string")), "nome");
        Map<String, Object> medicacao = objeto(campos(
                "nome", texto(), "principioAtivo", anulavel("string"), "concentracao", anulavel("string"),
                "dose", anulavel("string"), "horario", anulavel("string"), "observacao", anulavel("string")), "nome");
        Map<String, Object> dieta = Map.of("type", List.of("object", "null"),
                "properties", campos("aguaLitros", anulavel("number"), "refeicoes", lista(refeicao),
                        "suplementos", lista(suplemento), "medicacoes", lista(medicacao)));

        Map<String, Object> medidas = objeto(campos(ResultadoInterpretacao.PropostaAvaliacao.CHAVES.stream()
                .flatMap(chave -> java.util.stream.Stream.of(chave, anulavel("number"))).toArray()));
        Map<String, Object> avaliacao = objeto(campos(
                "data", anulavel("string"), "medidas", medidas, "observacao", anulavel("string")), "medidas");
        Map<String, Object> resposta = objeto(campos("pergunta", texto(), "resposta", texto()), "pergunta", "resposta");

        Map<String, Object> doGrupo = campos(
                "nomeAluno", anulavel("string"), "objetivo", anulavel("string"), "observacoes", anulavel("string"),
                "situacao", anulavel("string"), "pesos", lista(peso), "avaliacoes", lista(avaliacao),
                "anamnese", lista(resposta), "treino", treino, "dieta", dieta);
        if (alvo == br.com.treinos.api.leitura.Alvo.TREINO) {
            doGrupo.keySet().removeAll(List.of("pesos", "avaliacoes", "anamnese", "dieta"));
        } else if (alvo == br.com.treinos.api.leitura.Alvo.DIETA) {
            doGrupo.keySet().removeAll(List.of("pesos", "avaliacoes", "anamnese", "treino"));
        }
        Map<String, Object> grupo = objeto(doGrupo, "nomeAluno");
        return objeto(campos("grupos", lista(grupo)), "grupos");
    }

    private static Map<String, Object> objeto(Map<String, Object> propriedades, String... obrigatorias) {
        Map<String, Object> o = new LinkedHashMap<>();
        o.put("type", "object");
        o.put("properties", propriedades);
        o.put("required", List.of(obrigatorias));
        o.put("additionalProperties", false);
        return o;
    }

    private static Map<String, Object> campos(Object... paresNomeEsquema) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < paresNomeEsquema.length; i += 2) {
            m.put((String) paresNomeEsquema[i], paresNomeEsquema[i + 1]);
        }
        return m;
    }

    private static Map<String, Object> lista(Map<String, Object> itens) {
        return Map.of("type", "array", "items", itens);
    }

    private static Map<String, Object> texto() {
        return Map.of("type", "string");
    }

    private static Map<String, Object> inteiro() {
        return Map.of("type", "integer");
    }

    private static Map<String, Object> numero() {
        return Map.of("type", "number");
    }

    private static Map<String, Object> anulavel(String tipo) {
        return Map.of("type", List.of(tipo, "null"));
    }

    private static Map<String, Object> enumAnulavel(String... valores) {
        List<String> v = new java.util.ArrayList<>(List.of(valores));
        v.add(null);
        return Map.of("enum", v);
    }
}
