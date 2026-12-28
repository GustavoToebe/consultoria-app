package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FormatoDaArte;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Um desenho de {@code arte/desenho-do-post.json} (estilo, tipo de página e formato), o mesmo que o app lê. O que cada chave quer
 * dizer está em {@code scripts/arte/gerar-desenho-do-post.mjs}.
 */
record DesenhoDoPost(int margem, Map<String, String> cores, Map<String, String> noDestaque, Marca marca, Painel painel, int espaco,
                     List<Bloco> pilha) {

    record Marca(int x, int largura, int altura, int recuoX, int recuoY, int espaco, int raio, Nome nome) {
    }

    record Nome(String fonte, String cor, int maximo, int minimo) {
    }

    record Painel(int x, int largura, int recuo, int raio, int alturaMaxima) {
    }

    record Bloco(String tipo, String campo, String se, int x, int largura, int altura, int raio, String fonte, String cor, int maximo,
                 int minimo, int linhas) {
    }

    static Map<FormatoDaArte, DesenhoDoPost> carregar(String estilo, String tipoDePagina) {
        // Chave com erro de digitação não passa calada; número que o tipo do bloco não usa fica zero.
        JsonMapper json = JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES).build();
        try (InputStream in = DesenhoDoPost.class.getResourceAsStream("/arte/desenho-do-post.json")) {
            ObjectNode base = (ObjectNode) json.readTree(in).path(estilo).path(tipoDePagina);
            JsonNode formatos = base.remove("formatos");
            Map<FormatoDaArte, DesenhoDoPost> prontos = new EnumMap<>(FormatoDaArte.class);
            for (FormatoDaArte formato : FormatoDaArte.values()) {
                ObjectNode desenho = base.deepCopy();
                if (formatos != null && formatos.has(formato.name())) {
                    desenho.setAll((ObjectNode) formatos.get(formato.name()));
                }
                prontos.put(formato, json.treeToValue(desenho, DesenhoDoPost.class));
            }
            return prontos;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
