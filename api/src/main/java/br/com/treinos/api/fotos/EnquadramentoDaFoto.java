package br.com.treinos.api.fotos;

/**
 * Enquadramento de uma foto no lugar dela na comparação, com o ajuste do treinador (zoom, centro e giro). Função pura:
 * não lê arquivo nem desenha. Espelhada em {@code app/src/dominio/enquadramento.ts}; os dois lados repetem os casos de
 * {@code api/src/test/resources/paridade-enquadramento/enquadramento-casos.json}.
 * <p>
 * A foto gira primeiro (horário; w', h' = dimensões depois do giro). Cobrir: s0 = max(qw/w', qh/h'). Foto inteira:
 * sInt = min(qw/w', qh/h'). O zoom é relativo a s0 (1 = cobrir), de sInt/s0 a 3; a escala final é s = s0 · zoom. A janela
 * visível na foto girada mede qw/s × qh/s; o centro (fração de 0 a 1) fica preso para a janela não sair da foto em cada
 * eixo em que ela cabe, e vai ao meio no eixo em que ela é maior que a foto (ali sobra preto).
 */
public final class EnquadramentoDaFoto {

    public static final double ZOOM_MAXIMO = 3;
    /** Folga só no limite de baixo, que é derivado: o app manda exatamente o mínimo calculado com outra ordem de contas. */
    static final double FOLGA = 1e-6;

    private EnquadramentoDaFoto() {
    }

    /** Janela {@code x, y, largura, altura} em px da foto girada; x e y ficam negativos quando a janela é maior que a foto. */
    public record Resultado(double larguraGirada, double alturaGirada, double escalaCobrir, double escalaInteira,
                            double zoomMinimo, double escala, double x, double y, double largura, double altura) {
    }

    public static boolean rotacaoValida(double rotacao) {
        return rotacao == 0 || rotacao == 90 || rotacao == 180 || rotacao == 270;
    }

    public static boolean centroValido(double centro) {
        return centro >= 0 && centro <= 1;
    }

    /** A parte da faixa que não depende da foto: finito, positivo e até 3. */
    public static boolean zoomPossivel(double zoom) {
        return zoom > 0 && zoom <= ZOOM_MAXIMO;
    }

    public static boolean zoomNaFaixa(int largura, int altura, int larguraQuadro, int alturaQuadro, int rotacao, double zoom) {
        return zoomPossivel(zoom) && zoom >= zoomMinimo(largura, altura, larguraQuadro, alturaQuadro, rotacao) - FOLGA;
    }

    public static double zoomMinimo(int largura, int altura, int larguraQuadro, int alturaQuadro, int rotacao) {
        return calcular(largura, altura, larguraQuadro, alturaQuadro, 1, 0.5, 0.5, rotacao).zoomMinimo();
    }

    /** Supõe o ajuste já validado (rotação, centro e zoom na faixa). */
    public static Resultado calcular(int largura, int altura, int larguraQuadro, int alturaQuadro,
                                     double zoom, double centroX, double centroY, int rotacao) {
        boolean deitada = rotacao == 90 || rotacao == 270;
        double w = deitada ? altura : largura;
        double h = deitada ? largura : altura;
        double s0 = Math.max(larguraQuadro / w, alturaQuadro / h);
        double sInt = Math.min(larguraQuadro / w, alturaQuadro / h);
        double s = s0 * zoom;
        double jw = larguraQuadro / s;
        double jh = alturaQuadro / s;
        return new Resultado(w, h, s0, sInt, sInt / s0, s,
                inicio(centroX, w, jw), inicio(centroY, h, jh), jw, jh);
    }

    /** Começo da janela num eixo: centro preso para caber na foto, ou no meio se a janela é maior que ela. */
    private static double inicio(double centro, double foto, double janela) {
        if (janela > foto) {
            return (foto - janela) / 2;
        }
        double meio = Math.min(Math.max(centro * foto, janela / 2), foto - janela / 2);
        return meio - janela / 2;
    }
}
