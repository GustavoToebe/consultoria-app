package br.com.treinos.api.questionarios;

import tools.jackson.databind.JsonNode;

/**
 * Qual pergunta de uma versão é a da profissão, e o que se aproveita da resposta: a regra única da anamnese, do aceite, da fila de
 * interessados e do preenchimento. É a de destino {@code PROFISSAO}; sem ela (versão publicada antes, que não muda), a primeira TEXTO
 * sem outro destino com o id terminado em "profissao". Nunca mais de uma por versão.
 */
public final class PerguntaDeProfissao {

    private PerguntaDeProfissao() {
    }

    /** Id da pergunta de profissão do conteúdo; nulo se não há. */
    public static String id(JsonNode conteudo) {
        String peloId = null;
        for (JsonNode secao : conteudo.path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                if (!TipoPergunta.TEXTO.name().equals(p.path("tipo").asString(""))) continue;
                String id = p.path("id").asString("");
                String destino = p.path("destino").asString("");
                if (DestinoNoPerfil.PROFISSAO.name().equals(destino)) return id;
                if (peloId == null && destino.isEmpty() && id.endsWith("profissao")) peloId = id;
            }
        }
        return peloId;
    }

    /** A resposta como foi escrita, sem as pontas; nulo sem a pergunta ou em branco. */
    public static String resposta(JsonNode conteudo, JsonNode respostas) {
        String id = id(conteudo);
        if (id == null || respostas == null) return null;
        String texto = respostas.path(id).asString("").strip();
        return texto.isEmpty() ? null : texto;
    }

    /** Se cabe na ficha: o que passa do limite fica de fora, nunca cortado. */
    public static boolean cabeNaFicha(String profissao) {
        return profissao != null && profissao.length() <= LimitesQuestionario.PROFISSAO_TAMANHO;
    }
}
