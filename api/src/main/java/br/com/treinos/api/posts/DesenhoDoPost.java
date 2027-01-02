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
record DesenhoDoPost(int margem, Integer pe, Map<String, String> cores, Map<String, String> noDestaque, List<Enfeite> enfeites, Marca marca,
                     Painel painel, Foto foto, int espaco, Bloco autor, List<Bloco> pilha) {

    DesenhoDoPost {
        enfeites = enfeites == null ? List.of() : enfeites;
    }

    /** Uma forma no fundo da página, medida das bordas dela. */
    record Enfeite(int x, int largura, Integer topo, Integer base, Integer altura, int raio, String cor,
                   boolean acimaDaMarca, boolean menosNaUltima, Integer halo) {
    }

    record Marca(int x, int largura, int altura, int recuoX, int recuoY, int espaco, int raio, Arte.Alinhamento alinhar, Letra nome,
                 Map<String, Medidas> tamanhos, boolean noAlto) {
    }

    /** O que um tamanho da marca troca. */
    record Medidas(int x, int largura, int altura, int recuoX, int recuoY, Letra nome) {
    }

    /** A cor atrás de um texto. {@code forma}: BLOCO, JUSTA (na linha mais larga) ou LINHAS (uma por linha). */
    record Caixa(String forma, String cor, int recuoX, int recuoY, int raio, int borda) {
    }

    /** Como um texto é escrito, seja um bloco, o nome da marca, o cabeçalho de uma coluna, o nome ou o @. */
    record Letra(String fonte, String cor, int maximo, int minimo, int linhas, Arte.Alinhamento alinhar, Integer entrelinha,
                 boolean maiusculas, Caixa caixa, Arte.Brilho brilho) {

        Letra naCor(String outra) {
            return new Letra(fonte, outra, maximo, minimo, linhas, alinhar, entrelinha, maiusculas, caixa, brilho);
        }

        Letra noTamanho(int tamanho) {
            return new Letra(fonte, cor, tamanho, tamanho, linhas, alinhar, entrelinha, maiusculas, caixa, brilho);
        }

        Letra alinhada(Arte.Alinhamento lado) {
            return new Letra(fonte, cor, maximo, minimo, linhas, lado, entrelinha, maiusculas, caixa, brilho);
        }
    }

    record Painel(int x, int largura, int recuo, int raio, int alturaMaxima, boolean semFundo) {
    }

    /** A foto numa parte da página; {@code meio}: onde o texto fica quando a posição é o meio. */
    record Foto(int x, int largura, int topo, int base, int vao, int raio, DocumentoDoPost.Posicao meio) {
    }

    record Numeros(String fonte, String cor, int escala, int largura, int vao, String circulo) {
    }

    record Cartao(String cor, int recuoX, int recuoY, int raio) {
    }

    record Divisa(int altura, String cor) {
    }

    record Divisoria(int largura, String cor) {
    }

    /** As cores de uma das duas colunas. */
    record CartaoDaColuna(String fundo, String titulo, String texto, String enfeite) {
    }

    record Bloco(String tipo, String campo, String fixo, String se, int x, int largura, int altura, int raio, Integer depois,
                 String fonte, String cor, int maximo, int minimo, int linhas, Arte.Alinhamento alinhar, Integer entrelinha,
                 boolean maiusculas, Caixa caixa, int vao, int marcador, Numeros numeros, Cartao cartao, Divisa divisa, int entre,
                 Letra titulo, List<String> rotulos, List<CartaoDaColuna> cartoes, int recuo, boolean cheia, Divisoria divisoria,
                 Letra nome, Letra arroba, String circulo, Letra inicial, Arte.Brilho brilho) {

        Letra letra() {
            return new Letra(fonte, cor, maximo, minimo, linhas, alinhar, entrelinha, maiusculas, caixa, brilho);
        }

        boolean alturaFixa() {
            return tipo.equals("forma") || tipo.equals("autor");
        }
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
                    for (FormatoDaArte formato : FormatoDaArte.values()) {
                        ObjectNode desenho = json.createObjectNode();
                        // As trocas do formato também se somam por camada, e valem mais que as de qualquer uma.
                        ObjectNode doFormato = json.createObjectNode();
                        somar(desenho, doFormato, raiz.path(Estilo.MINIMALISTA.name()), tipo, formato);
                        if (estilo != Estilo.MINIMALISTA) {
                            somar(desenho, doFormato, raiz.path(estilo.name()), tipo, formato);
                        }
                        desenho.setAll(doFormato);
                        desenho.remove("formatos");
                        prontos.put(new Chave(estilo, tipo, formato), json.treeToValue(desenho, DesenhoDoPost.class));
                    }
                }
            }
            return Map.copyOf(prontos);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void somar(ObjectNode base, ObjectNode doFormato, JsonNode doEstilo, TipoDePagina tipo, FormatoDaArte formato) {
        for (String chave : new String[] {"*", tipo.name()}) {
            if (doEstilo.path(chave) instanceof ObjectNode parte) {
                base.setAll(parte);
                if (parte.path("formatos").path(formato.name()) instanceof ObjectNode troca) {
                    doFormato.setAll(troca);
                }
            }
        }
    }
}
