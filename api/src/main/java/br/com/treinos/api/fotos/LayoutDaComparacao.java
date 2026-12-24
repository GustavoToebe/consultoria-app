package br.com.treinos.api.fotos;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;

import java.util.ArrayList;
import java.util.List;

/**
 * Onde cada foto, o título, as etiquetas e a marca entram na imagem de comparação. Função pura: não lê arquivo nem desenha.
 * De 1 a 4 fotos ficam numa fileira só. Sem moldura, elas cobrem o quadro inteiro ({@link #montar}) e a logo vai por cima,
 * embaixo; com moldura ({@link #arte}), ficam dentro da margem, com o título em cima e a marca embaixo. Espelhada em
 * {@code app/src/dominio/comparacaoDeFotos.ts}; {@code paridade-arte/arte-casos.json} trava os dois.
 */
public final class LayoutDaComparacao {

    /** Cor do fundo da moldura: a da consultoria, quase preta ou branca. */
    public enum Moldura { MARCA, ESCURA, CLARA }

    public static final int LARGURA = FormatoDaArte.LARGURA;
    public static final int ESPACO = 8;
    public static final int MARGEM_LOGO = 24;

    private static final String BRANCO = "#FFFFFF";
    private static final String PRETO = "#000000";
    private static final String QUASE_PRETO = "#111111";
    private static final int MARGEM = 40;
    private static final int VAO = 12;
    private static final int RAIO = 20;
    /** No Stories, o Instagram cobre as pontas da tela: nada de texto nem logo antes daqui. */
    private static final int RESERVA_DO_STORIES = 250;
    private static final int FILETE = 14;
    private static final String ANTES = "Antes";
    private static final String DEPOIS = "Depois";

    private LayoutDaComparacao() {
    }

    /** {@code logo} é nulo quando a imagem sai sem logo. */
    public record Layout(int largura, int altura, List<Retangulo> fotos, Retangulo logo) {
    }

    /**
     * @param moldura {@code null} = só as fotos, sem título
     * @param titulo  {@code null} = sem título
     * @param antes   qual das duas fotos é a mais antiga, para as etiquetas "Antes" e "Depois"; {@code null} = sem etiquetas
     * @param logoLargura medidas naturais da logo; 0 = a consultoria não tem logo, e com moldura sai o nome dela
     */
    public record Opcoes(Moldura moldura, String titulo, Integer antes, boolean comMarca, int logoLargura, int logoAltura,
                         String nomeDaMarca, String corDaMarca, FonteDaArte fonteDaMarca) {
        boolean temLogo() {
            return comMarca && logoLargura > 0 && logoAltura > 0;
        }
    }

    public static Arte arte(FormatoDaArte formato, int quantidade, Opcoes o) {
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (o.moldura() == null) {
            Layout l = montar(formato, quantidade, o.temLogo(), o.logoLargura(), o.logoAltura());
            fotos(elementos, l.fotos(), 0);
            etiquetas(elementos, l.fotos(), o, formato == FormatoDaArte.STORIES ? RESERVA_DO_STORIES : 0, PRETO, BRANCO);
            if (l.logo() != null) {
                elementos.add(new Arte.Logo(l.logo()));
            }
            return new Arte(LARGURA, formato.altura(), PRETO, List.copyOf(elementos));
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
        int alturaDasFotos = formato.altura() - topo - base;
        int larguraDaFoto = (LARGURA - 2 * MARGEM - (quantidade - 1) * VAO) / quantidade;
        int inicio = (LARGURA - quantidade * larguraDaFoto - (quantidade - 1) * VAO) / 2;
        List<Retangulo> lugares = new ArrayList<>();
        for (int i = 0; i < quantidade; i++) {
            lugares.add(new Retangulo(inicio + i * (larguraDaFoto + VAO), topo, larguraDaFoto, alturaDasFotos));
        }
        if (o.moldura() != Moldura.MARCA) {
            // Filete no alto: a cor da consultoria aparece também na moldura neutra.
            elementos.add(new Arte.Forma(new Retangulo(0, 0, LARGURA, FILETE), o.corDaMarca(), 0));
        }
        if (o.titulo() != null) {
            elementos.add(new Arte.Texto(lugarDoTitulo(formato), o.titulo(), o.fonteDaMarca(), texto, maximoDoTitulo(formato), 36, 2));
        }
        fotos(elementos, lugares, RAIO);
        etiquetas(elementos, lugares, o, 0, fundo, texto);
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

    private static void fotos(List<Arte.Elemento> elementos, List<Retangulo> lugares, int raio) {
        for (int i = 0; i < lugares.size(); i++) {
            elementos.add(new Arte.Foto(lugares.get(i), raio, i));
        }
    }

    /** No alto da foto: embaixo cobririam os pés, e a logo sem moldura também fica lá. */
    private static void etiquetas(List<Arte.Elemento> elementos, List<Retangulo> lugares, Opcoes o, int reserva, String fundo, String cor) {
        if (o.antes() == null || lugares.size() != 2) {
            return;
        }
        for (int i = 0; i < 2; i++) {
            String texto = o.antes() == i ? ANTES : DEPOIS;
            Retangulo foto = lugares.get(i);
            int largura = FonteDaArte.TEXTO.largura(texto) * 30 / 1000 + 44;
            Retangulo lugar = new Retangulo(foto.x() + 20, foto.y() + Math.max(20, reserva), largura, 52);
            elementos.add(new Arte.Forma(lugar, fundo, 26));
            elementos.add(new Arte.Texto(lugar, texto, FonteDaArte.TEXTO, cor, 30, 30, 1));
        }
    }

    /**
     * Sem moldura: as fotos dividem o quadro inteiro.
     *
     * @param quantidade  de 1 a 4; 1 ocupa o quadro, 2 a 4 dividem a largura
     * @param comLogo     se a logo deve ser posicionada
     * @param logoLargura largura natural da logo, em px (ignorada sem logo)
     * @param logoAltura  altura natural da logo, em px
     */
    public static Layout montar(FormatoDaArte formato, int quantidade, boolean comLogo, int logoLargura, int logoAltura) {
        if (quantidade < 1 || quantidade > 4) {
            throw new IllegalArgumentException("A imagem usa de 1 a 4 fotos.");
        }
        int altura = formato.altura();
        int tileLargura = (LARGURA - (quantidade - 1) * ESPACO) / quantidade;
        int usado = quantidade * tileLargura + (quantidade - 1) * ESPACO;
        int origemX = (LARGURA - usado) / 2;
        List<Retangulo> fotos = new ArrayList<>();
        for (int i = 0; i < quantidade; i++) {
            fotos.add(new Retangulo(origemX + i * (tileLargura + ESPACO), 0, tileLargura, altura));
        }
        Retangulo logo = null;
        if (comLogo && logoLargura > 0 && logoAltura > 0) {
            int larguraLogo = LARGURA * 30 / 100;
            int alturaLogo = Math.max(1, (int) ((long) logoAltura * larguraLogo / logoLargura));
            logo = new Retangulo((LARGURA - larguraLogo) / 2, Math.max(0, altura - MARGEM_LOGO - alturaLogo),
                    larguraLogo, alturaLogo);
        }
        return new Layout(LARGURA, altura, List.copyOf(fotos), logo);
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
