package br.com.treinos.api.fotos;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.Retangulo;

import java.util.ArrayList;
import java.util.List;

/**
 * Onde cada foto, o título, as etiquetas e a marca entram na imagem de comparação. Função pura: não lê arquivo nem desenha.
 * De 1 a 4 fotos ficam numa fileira só, todas do mesmo tamanho e na proporção de {@link #proporcao}, centradas na área que sobra.
 * Sem moldura, a área vai de ponta a ponta na largura, e a logo tem faixa própria embaixo; o fundo é neutro, menos no
 * Stories, que leva a primeira foto desfocada atrás de tudo. Com moldura, a área fica dentro da margem, com o título em cima e a marca embaixo. Espelhada em {@code app/src/dominio/comparacaoDeFotos.ts};
 * {@code paridade-arte/arte-casos.json} trava os dois.
 */
public final class LayoutDaComparacao {

    /** Cor do fundo da moldura: a da consultoria, quase preta ou branca. */
    public enum Moldura { MARCA, ESCURA, CLARA }

    public static final int LARGURA = FormatoDaArte.LARGURA;
    private static final String BRANCO = "#FFFFFF";
    private static final String PRETO = "#000000";
    private static final String QUASE_PRETO = "#111111";
    private static final int MARGEM = 40;
    private static final int VAO = 12;
    private static final int VAO_SEM_MOLDURA = 8;
    private static final int RAIO = 20;
    /** No Stories, o Instagram cobre as pontas da tela: nada de texto nem logo antes daqui. */
    private static final int RESERVA_DO_STORIES = 250;
    private static final int FILETE = 14;
    private static final String ANTES = "Antes";
    private static final String DEPOIS = "Depois";

    private LayoutDaComparacao() {
    }

    /**
     * @param moldura {@code null} = só as fotos, sem título
     * @param titulo  {@code null} = sem título
     * @param antes   qual das duas fotos é a mais antiga, para as etiquetas "Antes" e "Depois"; {@code null} = sem etiquetas
     * @param logoLargura medidas naturais da logo; 0 = a consultoria não tem logo, e com moldura sai o nome dela
     * @param proporcao largura ÷ altura de cada foto na imagem ({@link #proporcao})
     */
    public record Opcoes(Moldura moldura, String titulo, Integer antes, boolean comMarca, int logoLargura, int logoAltura,
                         String nomeDaMarca, String corDaMarca, FonteDaArte fonteDaMarca, double proporcao) {
        boolean temLogo() {
            return comMarca && logoLargura > 0 && logoAltura > 0;
        }
    }

    /**
     * Largura ÷ altura do quadro das fotos, a mesma em todos os formatos: a média das fotos da imagem, presa. Com "Ver a foto
     * inteira", a daquela foto. Espelhada em {@code proporcaoDoQuadro} no app, com a soma na mesma ordem.
     *
     * @param fotos   tamanho de cada foto já girada
     * @param inteira índice da foto de "Ver a foto inteira"; negativo = nenhuma
     */
    public static double proporcao(List<FotoDaArte.Alvo> fotos, int inteira) {
        if (inteira >= 0) {
            FotoDaArte.Alvo foto = fotos.get(inteira);
            return Math.clamp(foto.largura() / (double) foto.altura(), 0.45, 1.8);
        }
        double soma = 0;
        for (FotoDaArte.Alvo foto : fotos) {
            soma += foto.largura() / (double) foto.altura();
        }
        double media = soma / fotos.size();
        return fotos.size() <= 2 ? Math.clamp(media, 2.0 / 3, 4.0 / 5) : Math.clamp(media, 0.5, 0.75);
    }

    /** Fundo escuro pede a segunda logo, quando a consultoria tem. */
    static boolean fundoEscuro(Moldura moldura, String corDaMarca) {
        return moldura == null || moldura == Moldura.ESCURA || (moldura == Moldura.MARCA && BRANCO.equals(textoSobre(corDaMarca)));
    }

    public static Arte arte(FormatoDaArte formato, int quantidade, Opcoes o) {
        if (quantidade < 1 || quantidade > 4) {
            throw new IllegalArgumentException("A imagem usa de 1 a 4 fotos.");
        }
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (o.moldura() == null) {
            int reserva = formato == FormatoDaArte.STORIES ? RESERVA_DO_STORIES : 0;
            int fim = formato.altura() - (o.temLogo() ? base(formato, true) : reserva);
            List<Retangulo> lugares = encaixar(quantidade, 0, LARGURA, reserva, fim - reserva, VAO_SEM_MOLDURA, o.proporcao());
            if (formato == FormatoDaArte.STORIES) {
                elementos.add(new Arte.Desfoque(new Retangulo(0, 0, LARGURA, formato.altura()), 0));
            }
            fotos(elementos, lugares, 0);
            etiquetas(elementos, lugares, o, PRETO, BRANCO);
            if (o.temLogo()) {
                elementos.add(new Arte.Logo(lugarDaMarca(formato)));
            }
            return new Arte(LARGURA, formato.altura(), QUASE_PRETO, List.copyOf(elementos));
        }
        String fundo = switch (o.moldura()) {
            case MARCA -> o.corDaMarca();
            case ESCURA -> QUASE_PRETO;
            case CLARA -> BRANCO;
        };
        String texto = switch (o.moldura()) {
            case MARCA -> textoSobre(fundo);
            case ESCURA -> BRANCO;
            case CLARA -> QUASE_PRETO;
        };
        int topo = topo(formato, o.titulo() != null);
        int base = base(formato, o.comMarca());
        List<Retangulo> lugares = encaixar(quantidade, MARGEM, LARGURA - 2 * MARGEM, topo, formato.altura() - topo - base, VAO,
                o.proporcao());
        if (o.moldura() != Moldura.MARCA) {
            // Filete no alto: a cor da consultoria aparece também na moldura neutra.
            elementos.add(new Arte.Forma(new Retangulo(0, 0, LARGURA, FILETE), o.corDaMarca(), 0));
        }
        if (o.titulo() != null) {
            elementos.add(new Arte.Texto(lugarDoTitulo(formato), o.titulo(), o.fonteDaMarca(), texto, maximoDoTitulo(formato), 36, 2));
        }
        fotos(elementos, lugares, RAIO);
        etiquetas(elementos, lugares, o, fundo, texto);
        if (o.comMarca()) {
            Retangulo lugar = lugarDaMarca(formato);
            elementos.add(o.temLogo() ? new Arte.Logo(lugar) : new Arte.Texto(lugar, o.nomeDaMarca(), o.fonteDaMarca(), texto, 48, 24, 1));
        }
        return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
    }

    private static int topo(FormatoDaArte formato, boolean comTitulo) {
        return switch (formato) {
            case QUADRADO -> comTitulo ? 148 : MARGEM;
            case FEED -> comTitulo ? 188 : MARGEM;
            case STORIES -> comTitulo ? 440 : RESERVA_DO_STORIES;
        };
    }

    private static int base(FormatoDaArte formato, boolean comMarca) {
        return switch (formato) {
            case QUADRADO -> comMarca ? 116 : MARGEM;
            case FEED -> comMarca ? 136 : MARGEM;
            case STORIES -> comMarca ? 360 : RESERVA_DO_STORIES;
        };
    }

    private static Retangulo lugarDoTitulo(FormatoDaArte formato) {
        return switch (formato) {
            case QUADRADO -> new Retangulo(64, 24, 952, 108);
            case FEED -> new Retangulo(64, 32, 952, 132);
            case STORIES -> new Retangulo(64, RESERVA_DO_STORIES, 952, 166);
        };
    }

    private static int maximoDoTitulo(FormatoDaArte formato) {
        return switch (formato) {
            case QUADRADO -> 84;
            case FEED -> 100;
            case STORIES -> 124;
        };
    }

    private static Retangulo lugarDaMarca(FormatoDaArte formato) {
        return switch (formato) {
            case QUADRADO -> new Retangulo(240, 984, 600, 76);
            case FEED -> new Retangulo(240, 1236, 600, 92);
            case STORIES -> new Retangulo(240, 1584, 600, 86);
        };
    }

    /** As fotos no maior tamanho da proporção que cabe na área, lado a lado e centradas nela. */
    private static List<Retangulo> encaixar(int quantidade, int x, int larguraDaArea, int y, int alturaDaArea, int vao,
                                            double proporcao) {
        int largura = Math.min((larguraDaArea - (quantidade - 1) * vao) / quantidade, (int) Math.floor(alturaDaArea * proporcao));
        int altura = Math.min(alturaDaArea, (int) Math.floor(largura / proporcao));
        int inicio = x + (larguraDaArea - quantidade * largura - (quantidade - 1) * vao) / 2;
        int topo = y + (alturaDaArea - altura) / 2;
        List<Retangulo> lugares = new ArrayList<>();
        for (int i = 0; i < quantidade; i++) {
            lugares.add(new Retangulo(inicio + i * (largura + vao), topo, largura, altura));
        }
        return lugares;
    }

    private static void fotos(List<Arte.Elemento> elementos, List<Retangulo> lugares, int raio) {
        for (int i = 0; i < lugares.size(); i++) {
            elementos.add(new Arte.Foto(lugares.get(i), raio, i));
        }
    }

    /** Dentro da foto, no alto: embaixo cobririam os pés. */
    private static void etiquetas(List<Arte.Elemento> elementos, List<Retangulo> lugares, Opcoes o, String fundo, String cor) {
        if (o.antes() == null || lugares.size() != 2) {
            return;
        }
        for (int i = 0; i < 2; i++) {
            String texto = o.antes() == i ? ANTES : DEPOIS;
            Retangulo foto = lugares.get(i);
            int largura = FonteDaArte.TEXTO.largura(texto) * 30 / 1000 + 44;
            Retangulo lugar = new Retangulo(foto.x() + 20, foto.y() + 20, largura, 52);
            elementos.add(new Arte.Forma(lugar, fundo, 26));
            elementos.add(new Arte.Texto(lugar, texto, FonteDaArte.TEXTO, cor, 30, 30, 1));
        }
    }

    /** Branco ou preto, o que der maior contraste (WCAG); a conta de {@code textoSobre} em {@code tema/tokens.ts}. */
    static String textoSobre(String fundo) {
        double l = luminancia(fundo);
        return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? BRANCO : PRETO;
    }

    private static double luminancia(String hex) {
        int n = Integer.parseInt(hex.substring(1), 16);
        return 0.2126 * canal(n >> 16) + 0.7152 * canal(n >> 8) + 0.0722 * canal(n);
    }

    private static double canal(int valor) {
        double s = (valor & 0xFF) / 255.0;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
}
