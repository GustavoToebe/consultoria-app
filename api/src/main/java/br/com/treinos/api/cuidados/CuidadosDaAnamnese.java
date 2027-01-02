package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoDoAlunoRequest;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * A resposta da pergunta {@code CUIDADOS_DE_SAUDE} da anamnese: a lista do que o aluno marcou, no mesmo formato do "Minha
 * saúde". Regra pura: confere e limpa a resposta e monta o pedido de cada item; quem grava é o {@link CuidadoService}.
 */
public final class CuidadosDaAnamnese {

    public static final String TIPO = "CUIDADOS_DE_SAUDE";
    static final int MAXIMO = 20;

    private CuidadosDaAnamnese() {
    }

    /** A resposta só com os campos conhecidos; nulo se não for uma lista válida (a mensagem nunca repete o digitado). */
    public static ArrayNode limpar(JsonMapper json, JsonNode resposta) {
        if (!resposta.isArray() || resposta.size() > MAXIMO) {
            return null;
        }
        ArrayNode limpa = json.createArrayNode();
        for (JsonNode item : resposta) {
            CuidadoDoAlunoRequest r = ler(json, item);
            if (r == null || r.tipo() == null || longo(r.nomeDoAlimento(), 160) || longo(r.oQue(), 500) || longo(r.regiaoTexto(), 80)
                    || longo(r.gravidadeInformada(), 80)) {
                return null;
            }
            ObjectNode campos = json.valueToTree(r);
            campos.remove(List.of("versao", "pedidoId"));
            limpa.add(campos);
        }
        return limpa;
    }

    /** Um pedido por item das perguntas de cuidado; o {@code pedidoId} é fixo por anamnese, pergunta e posição. */
    public static List<CuidadoDoAlunoRequest> pedidos(JsonMapper json, JsonNode modelo, JsonNode respostas, UUID anamneseId) {
        List<CuidadoDoAlunoRequest> saida = new ArrayList<>();
        for (JsonNode secao : modelo.path("secoes")) {
            for (JsonNode pergunta : secao.path("perguntas")) {
                if (!TIPO.equals(pergunta.path("tipo").asString())) {
                    continue;
                }
                String perguntaId = pergunta.path("id").asString();
                int posicao = 0;
                for (JsonNode item : respostas.path(perguntaId)) {
                    CuidadoDoAlunoRequest r = ler(json, item);
                    UUID pedido = UUID.nameUUIDFromBytes(
                            (anamneseId + ":" + perguntaId + ":" + posicao++).getBytes(StandardCharsets.UTF_8));
                    saida.add(new CuidadoDoAlunoRequest(r.tipo(), r.codigo(), r.nomeDoAlimento(), r.oQue(), r.regiao(), r.regiaoTexto(),
                            r.lado(), r.gravidadeInformada(), r.inicio(), null, pedido));
                }
            }
        }
        return saida;
    }

    private static CuidadoDoAlunoRequest ler(JsonMapper json, JsonNode item) {
        if (!item.isObject()) {
            return null;
        }
        try {
            return json.treeToValue(item, CuidadoDoAlunoRequest.class);
        } catch (JacksonException invalido) {
            return null;
        }
    }

    private static boolean longo(String texto, int maximo) {
        return texto != null && texto.length() > maximo;
    }
}
