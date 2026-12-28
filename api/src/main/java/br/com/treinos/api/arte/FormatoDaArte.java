package br.com.treinos.api.arte;

/** Medidas das imagens para redes sociais: quadrado (1:1), feed vertical (4:5) e stories (9:16). Espelho de {@code app/src/dominio/arte.ts}. */
public enum FormatoDaArte {
    QUADRADO(1080, "Quadrado"),
    FEED(1350, "Feed"),
    STORIES(1920, "Stories");

    public static final int LARGURA = 1080;

    private final int altura;
    private final String pasta;

    FormatoDaArte(int altura, String pasta) {
        this.altura = altura;
        this.pasta = pasta;
    }

    public int altura() {
        return altura;
    }

    /** Pasta do formato no ZIP. */
    public String pasta() {
        return pasta;
    }

    /** {@code feed.jpg}. */
    public String arquivo() {
        return pasta.toLowerCase(java.util.Locale.ROOT) + ".jpg";
    }
}
