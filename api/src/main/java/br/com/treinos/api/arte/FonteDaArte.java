package br.com.treinos.api.arte;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Font;
import java.awt.FontFormatException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;

/**
 * Fontes que a arte escreve: {@code TEXTO} (a do app), {@code TEXTO_LEVE} e {@code SERIFADA} (só dos posts) e uma para cada
 * {@code Consultoria.Fonte}, com o mesmo código. As larguras
 * vêm de {@code arte/larguras-das-fontes.json}, a mesma tabela do app ({@code scripts/arte/gerar-larguras.mjs}): o texto quebra e
 * encolhe igual na prévia e no arquivo.
 */
public enum FonteDaArte {
    TEXTO, PADRAO, METAL, ESPORTIVA, CONDENSADA, BLOCO, IMPACTO, VELOCIDADE, TECNICA, MILITAR, GOTICA, PINCEL, UNIVERSITARIA,
    ELEGANTE, ARREDONDADA, FUTURISTA, QUADRINHOS, TEXTO_LEVE, SERIFADA;

    private final int[] larguras = new int[0x2200];
    private String arquivo;
    private int capitular;
    private volatile Font fonte;

    static {
        JsonNode raiz;
        try (InputStream in = recurso("larguras-das-fontes.json")) {
            raiz = JsonMapper.builder().build().readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        String caracteres = raiz.path("caracteres").asString();
        for (FonteDaArte f : values()) {
            JsonNode dados = raiz.path("fontes").path(f.name());
            f.arquivo = dados.path("arquivo").asString();
            f.capitular = dados.path("capitular").asInt();
            for (int i = 0; i < caracteres.length(); i++) {
                f.larguras[caracteres.charAt(i)] = dados.path("larguras").path(i).asInt();
            }
        }
    }

    /** Altura da maiúscula, em milésimos do tamanho da fonte. */
    public int capitular() {
        return capitular;
    }

    /** Largura do texto em milésimos do tamanho da fonte (sem kerning). */
    public int largura(String texto) {
        int soma = 0;
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            soma += c < larguras.length ? larguras[c] : 0;
        }
        return soma;
    }

    /** Toda letra do texto existe na fonte (emoji e outros alfabetos, não). */
    public boolean escreve(String texto) {
        return texto.chars().allMatch(c -> c < larguras.length && larguras[c] > 0);
    }

    Font fonte() {
        Font pronta = fonte;
        if (pronta == null) {
            try (InputStream in = recurso("fontes/" + arquivo)) {
                pronta = Font.createFont(Font.TRUETYPE_FONT, in);
                fonte = pronta;
            } catch (IOException | FontFormatException e) {
                throw new IllegalStateException("fonte da arte ilegível: " + arquivo, e);
            }
        }
        return pronta;
    }

    private static InputStream recurso(String nome) {
        InputStream in = FonteDaArte.class.getResourceAsStream("/arte/" + nome);
        if (in == null) {
            throw new IllegalStateException("recurso da arte ausente: " + nome);
        }
        return in;
    }
}
