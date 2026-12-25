package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.posts.DocumentoDoPost.Estilo;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Um desenho de {@code arte/desenho-do-post.json} (estilo, tipo de página e formato), o mesmo que o app lê. O que cada chave quer
 * dizer, e como estilo, tipo e formato se somam, está em {@code scripts/arte/gerar-desenho-do-post.mjs}.
 */
record DesenhoDoPost(int margem, Map<String, String> cores, Map<String, String> noDestaque, Marca marca, Painel painel, int espaco,
                     Bloco autor, List<Bloco> pilha) {

    record Marca(int x, int largura, int altura, int recuoX, int recuoY, int espaco, int raio, Letra nome,
                 Map<String, Medidas> tamanhos) {
    }

    /** O que um tamanho da marca troca. */
    record Medidas(int x, int largura, int altura, int recuoX, int recuoY, Letra nome) {
    }

    /** A letra de um texto que não é um bloco: nome da marca, cabeçalho de coluna, nome e @. */
    record Letra(String fonte, String cor, int maximo, int minimo, int linhas, Arte.Alinhamento alinhar) {
    }

    record Painel(int x, int largura, int recuo, int raio, int alturaMaxima) {
    }

    record Bloco(String tipo, String campo, String se, int x, int largura, int altura, int raio, String fonte, String cor, int maximo,
                 int minimo, int linhas, Arte.Alinhamento alinhar, int vao, int marcador, int entre, Letra titulo,
                 List<String> rotulos, Letra nome, Letra arroba) {
    }

    private record Chave(Estilo estilo, TipoDePagina tipo, FormatoDaArte formato) {
    }

    private static final Map<Chave, DesenhoDoPost> PRONTOS = carregar();

    static DesenhoDoPost de(Estilo estilo, TipoDePagina tipo, FormatoDaArte formato) {
        return PRONTOS.get(new Chave(estilo, tipo, formato));
    }

    /** Todos de uma vez: chave com erro de digitação falha no primeiro teste, não na hora de baixar. */
    private static Map<Chave, DesenhoDoPost> carregar() {
        // Número que o tipo do bloco não usa fica zero.
        JsonMapper json = JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES).build();
        try (InputStream in = DesenhoDoPost.class.getResourceAsStream("/arte/desenho-do-post.json")) {
            JsonNode raiz = json.readTree(in);
            Map<Chave, DesenhoDoPost> prontos = new HashMap<>();
            for (Estilo estilo : Estilo.values()) {
                for (TipoDePagina tipo : TipoDePagina.values()) {
                    ObjectNode base = json.createObjectNode();
                    somar(base, raiz.path(Estilo.MINIMALISTA.name()), tipo);
                    if (estilo != Estilo.MINIMALISTA) {
                        somar(base, raiz.path(estilo.name()), tipo);
                    }
                    JsonNode formatos = base.remove("formatos");
                    for (FormatoDaArte formato : FormatoDaArte.values()) {
                        ObjectNode desenho = base.deepCopy();
                        if (formatos != null && formatos.path(formato.name()) instanceof ObjectNode troca) {
                            desenho.setAll(troca);
                        }
                        prontos.put(new Chave(estilo, tipo, formato), json.treeToValue(desenho, DesenhoDoPost.class));
                    }
                }
            }
            return Map.copyOf(prontos);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void somar(ObjectNode base, JsonNode doEstilo, TipoDePagina tipo) {
        for (String chave : new String[] {"*", tipo.name()}) {
            if (doEstilo.path(chave) instanceof ObjectNode parte) {
                base.setAll(parte);
            }
        }
    }
}
