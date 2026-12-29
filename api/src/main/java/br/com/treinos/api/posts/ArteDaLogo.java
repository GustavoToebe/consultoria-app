package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.TextoDaArte;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static br.com.treinos.api.posts.ArteDoPost.CLARO;
import static br.com.treinos.api.posts.ArteDoPost.NOITE;
import static br.com.treinos.api.posts.ArteDoPost.brilhoDe;
import static br.com.treinos.api.posts.ArteDoPost.contraste;
import static br.com.treinos.api.posts.ArteDoPost.mistura;
import static br.com.treinos.api.posts.ArteDoPost.textoSobre;

/**
 * Cinco logos montadas com o nome e a cor da consultoria, na mesma descrição ({@link Arte}) dos posts: sem IA e sem crédito. A
 * prévia do app desenha a {@code Arte} que sai daqui, então não há segunda conta no app. O nome diminui ou quebra em duas linhas;
 * o que nem assim cabe, ou que a fonte não escreve, é recusado: logo não leva reticências.
 */
final class ArteDaLogo {

    enum Modelo {
        MINIMALISTA(true, "#111318", "#FFFFFF", "#FFFFFF", "#111318"),
        IMPACTO(true, "#0B0B0B", "#FFFFFF", "#FFFFFF", "#0B0B0B"),
        ELEGANTE(false, "#1C1A17", "#F0ECE2", "#F0ECE2", "#1C1A17"),
        MODERNO(false, "#17181B", "#F3F2EE", "#F3F2EE", "#17181B"),
        NEON(true, NOITE, CLARO, "#FFFFFF", NOITE);

        /** O fundo do cartão que a pessoa escolheu é o escuro. */
        final boolean nasceEscuro;
        final String fundoEscuro;
        final String textoNoEscuro;
        final String fundoClaro;
        final String textoNoClaro;

        Modelo(boolean nasceEscuro, String fundoEscuro, String textoNoEscuro, String fundoClaro, String textoNoClaro) {
            this.nasceEscuro = nasceEscuro;
            this.fundoEscuro = fundoEscuro;
            this.textoNoEscuro = textoNoEscuro;
            this.fundoClaro = fundoClaro;
            this.textoNoClaro = textoNoClaro;
        }
    }

    /**
     * {@code PARA_O_APP} é a logo principal: a do cartão, justa e com o fundo dela, porque o app a mostra nos dois temas.
     * {@code PARA_O_APP_ESCURA} é a segunda (posts de fundo escuro): letra clara, sem fundo.
     */
    enum Variante {
        CLARA, ESCURA, TRANSPARENTE, QUADRADA, PARA_O_APP, PARA_O_APP_ESCURA
    }

    /** {@code semFundo}: o que a arte não cobre sai transparente. */
    record Desenho(Arte arte, boolean semFundo) {
    }

    static final int NOME_MAXIMO = 60;
    /** O pedido acima disto nem é limpo: folga para os espaços repetidos de um nome que cabe. */
    private static final int PEDIDO_MAXIMO = 200;
    private static final int LETRA_MINIMA = 20;
    private static final int LARGURA_DO_NOME = 780;
    private static final int CARTAO_LARGURA = 1020;
    private static final int CARTAO_ALTURA = 600;
    private static final int LADO = 1080;
    private static final int MARGEM = 48;

    private ArteDaLogo() {
    }

    /** O cartão que aparece para escolher. */
    static Arte previa(Modelo m, String nome, String cor) {
        return montar(m, m.nasceEscuro ? Variante.ESCURA : Variante.CLARA, nome, cor).arte();
    }

    static Desenho montar(Modelo m, Variante v, String nome, String cor) {
        String escrito = nome == null || nome.length() > PEDIDO_MAXIMO ? "" : TextoDaArte.limpar(nome);
        if (escrito.isEmpty() || escrito.length() > NOME_MAXIMO) {
            throw PostException.nomeDaLogo("Escreva o nome da logo, com até " + NOME_MAXIMO + " caracteres.");
        }
        boolean escuro = switch (v) {
            case CLARA, TRANSPARENTE -> false;
            case ESCURA, PARA_O_APP_ESCURA -> true;
            case QUADRADA, PARA_O_APP -> m.nasceEscuro;
        };
        String fundo = escuro ? m.fundoEscuro : m.fundoClaro;
        Grupo g = grupo(m, escrito, cor, escuro, fundo);
        boolean justa = v == Variante.TRANSPARENTE || v == Variante.PARA_O_APP || v == Variante.PARA_O_APP_ESCURA;
        int margem = MARGEM + g.folga();
        int largura = justa ? g.largura() + 2 * margem : v == Variante.QUADRADA ? LADO : CARTAO_LARGURA;
        int altura = justa ? g.altura() + 2 * margem : v == Variante.QUADRADA ? LADO : CARTAO_ALTURA;
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (v == Variante.PARA_O_APP) {
            elementos.add(new Arte.Forma(new Retangulo(0, 0, largura, altura), fundo, 32));
        }
        // O halo é parte do fundo: sem fundo, sai só o brilho das letras.
        if (m == Modelo.NEON && (!justa || v == Variante.PARA_O_APP)) {
            elementos.add(new Arte.Halo(new Retangulo(0, 0, largura, altura), g.brilho(), escuro ? 28 : 14));
        }
        int dx = (largura - g.largura()) / 2;
        int dy = (altura - g.altura()) / 2;
        g.elementos().forEach(e -> elementos.add(mover(e, dx, dy)));
        return new Desenho(new Arte(largura, altura, fundo, List.copyOf(elementos)), justa);
    }

    /** As peças a partir do canto (0, 0); {@code folga}: o que o brilho passa delas. */
    private record Grupo(List<Arte.Elemento> elementos, int largura, int altura, int folga, String brilho) {
        Grupo(List<Arte.Elemento> elementos, int largura, int altura) {
            this(elementos, largura, altura, 0, null);
        }
    }

    private static Grupo grupo(Modelo m, String nome, String cor, boolean escuro, String fundo) {
        String texto = escuro ? m.textoNoEscuro : m.textoNoClaro;
        String marca = visivel(cor, fundo);
        return switch (m) {
            case MINIMALISTA -> {
                Arte.Texto t = justo(nome.toLowerCase(Locale.ROOT), FonteDaArte.PADRAO, texto, 170, LARGURA_DO_NOME, null);
                TextoDaArte.Resultado r = TextoDaArte.ajustar(t);
                TextoDaArte.Linha ultima = r.linhas().getLast();
                // O ponto na cor da marca, depois da última linha (que fica no meio do lugar).
                int ponto = Math.max(8, r.tamanho() * 16 / 100);
                int x = (t.lugar().largura() + largura(t.fonte(), ultima.texto(), r.tamanho())) / 2 + ponto / 3;
                yield new Grupo(List.of(t, new Arte.Forma(new Retangulo(x, (int) Math.round(ultima.base()) - ponto, ponto, ponto), marca,
                        ponto / 2)), Math.max(t.lugar().largura(), x + ponto), t.lugar().altura());
            }
            case IMPACTO -> {
                Arte.Texto t = justo(nome.toUpperCase(Locale.ROOT), FonteDaArte.BLOCO, textoSobre(marca), 200, LARGURA_DO_NOME, null);
                int w = t.lugar().largura() + 80;
                int h = t.lugar().altura() + 48;
                yield new Grupo(List.of(new Arte.Forma(new Retangulo(0, 0, w, h), marca, 0), mover(t, 40, 24)), w, h);
            }
            case ELEGANTE -> {
                Arte.Texto t = justo(nome, FonteDaArte.SERIFADA, texto, 160, LARGURA_DO_NOME, null);
                Arte.Texto sub = nome.toLowerCase(Locale.ROOT).contains("consultoria") ? null
                        : justo("CONSULTORIA", FonteDaArte.TEXTO_LEVE, texto, 40, LARGURA_DO_NOME, null);
                int w = Math.max(t.lugar().largura(), Math.max(120, sub == null ? 0 : sub.lugar().largura()));
                int y = t.lugar().altura() + 20;
                List<Arte.Elemento> em = new ArrayList<>();
                em.add(mover(t, (w - t.lugar().largura()) / 2, 0));
                em.add(new Arte.Forma(new Retangulo((w - 120) / 2, y, 120, 5), marca, 0));
                if (sub != null) {
                    em.add(mover(sub, (w - sub.lugar().largura()) / 2, y + 25));
                }
                yield new Grupo(em, w, sub == null ? y + 5 : y + 25 + sub.lugar().altura());
            }
            case MODERNO -> {
                int lado = 170;
                Arte.Texto t = justo(nome, FonteDaArte.PADRAO, texto, 110, LARGURA_DO_NOME - lado, null);
                t = new Arte.Texto(t.lugar(), t.texto(), t.fonte(), t.cor(), t.maximo(), t.minimo(), t.linhas(),
                        Arte.Alinhamento.ESQUERDA, null, null);
                int h = Math.max(lado, t.lugar().altura());
                String inicial = nome.substring(0, nome.offsetByCodePoints(0, 1)).toUpperCase(Locale.ROOT);
                Retangulo quadrado = new Retangulo(0, (h - lado) / 2, lado, lado);
                yield new Grupo(List.of(new Arte.Forma(quadrado, marca, 32),
                        new Arte.Texto(quadrado, inicial, FonteDaArte.PADRAO, textoSobre(marca), 100, 100, 1),
                        mover(t, lado + 36, (h - t.lugar().altura()) / 2)), lado + 36 + t.lugar().largura(), h);
            }
            case NEON -> {
                String brilho = escuro ? brilhoDe(cor) : marca;
                Arte.Texto t = justo(nome.toUpperCase(Locale.ROOT), FonteDaArte.PADRAO, texto, 150, LARGURA_DO_NOME,
                        new Arte.Brilho(brilho, 14, 4, escuro ? 16 : 10));
                yield new Grupo(List.of(t), t.lugar().largura(), t.lugar().altura(), 14, brilho);
            }
        };
    }

    /** O texto no menor retângulo em que ele sai igual, em até duas linhas. */
    private static Arte.Texto justo(String escrito, FonteDaArte fonte, String cor, int maximo, int largura, Arte.Brilho brilho) {
        if (!fonte.escreve(escrito)) {
            throw PostException.nomeDaLogo("A logo não consegue escrever algum caractere deste nome, como um emoji.");
        }
        Arte.Texto livre = new Arte.Texto(new Retangulo(0, 0, largura, 10_000), escrito, fonte, cor, maximo, LETRA_MINIMA, 2, null, null,
                brilho);
        TextoDaArte.Resultado r = TextoDaArte.ajustar(livre);
        if (r.cortado()) {
            throw PostException.nomeDaLogo("Este nome não cabe na logo. Use um mais curto.");
        }
        int w = r.linhas().stream().mapToInt(l -> largura(fonte, l.texto(), r.tamanho())).max().orElseThrow();
        int h = (r.linhas().size() * r.tamanho() * TextoDaArte.entrelinha(livre) + 99) / 100;
        return new Arte.Texto(new Retangulo(0, 0, w, h), escrito, fonte, cor, maximo, LETRA_MINIMA, 2, null, null, brilho);
    }

    private static int largura(FonteDaArte fonte, String linha, int tamanho) {
        return (fonte.largura(linha) * tamanho + 999) / 1000;
    }

    /** A cor da marca; a que some no fundo é levada em direção ao claro ou ao escuro até aparecer. */
    static String visivel(String cor, String fundo) {
        String saida = cor;
        for (int q = 90; q >= 0 && contraste(saida, fundo) < 3; q -= 10) {
            saida = mistura(cor, textoSobre(fundo), q);
        }
        return saida;
    }

    private static Arte.Elemento mover(Arte.Elemento e, int dx, int dy) {
        Retangulo l = e.lugar();
        Retangulo novo = new Retangulo(l.x() + dx, l.y() + dy, l.largura(), l.altura());
        return switch (e) {
            case Arte.Forma f -> new Arte.Forma(novo, f.cor(), f.raio());
            case Arte.Texto t -> new Arte.Texto(novo, t.texto(), t.fonte(), t.cor(), t.maximo(), t.minimo(), t.linhas(), t.alinhar(),
                    t.entrelinha(), t.brilho());
            default -> throw new IllegalStateException("peça inesperada na logo: " + e);
        };
    }
}
