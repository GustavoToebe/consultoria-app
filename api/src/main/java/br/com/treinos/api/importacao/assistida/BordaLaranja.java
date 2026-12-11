package br.com.treinos.api.importacao.assistida;

import org.apache.pdfbox.contentstream.PDFGraphicsStreamEngine;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.PDImage;

import java.awt.geom.Point2D;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * Lê de uma página de PDF as linhas de traço laranja (cor (1,0.5,0.2), a borda que o formato do concorrente usa para
 * agrupar superset e substituições) e diz, para cada linha de texto, a que grupo ela pertence. Uma linha está num grupo
 * quando há traço vertical laranja nas duas laterais (margens esquerda e direita) na altura dela; um traço horizontal
 * laranja entre duas linhas seguidas separa um grupo do seguinte. Só páginas sem rotação. O que não deu para ler não
 * inventa grupo: sai tudo 0 (o chamador avisa).
 */
final class BordaLaranja extends PDFGraphicsStreamEngine {

    /** Distância mínima entre as duas laterais, em pontos. */
    private static final double LARGURA_MINIMA = 40;

    private record Segmento(double x1, double y1, double x2, double y2) {
    }

    private final double altura;
    private final double baseX;
    private final double baseY;
    private final List<Segmento> verticais = new ArrayList<>();
    private final List<Segmento> horizontais = new ArrayList<>();
    private final List<Segmento> caminho = new ArrayList<>();
    private Point2D.Float atual = new Point2D.Float();
    private Point2D.Float inicio = new Point2D.Float();

    private BordaLaranja(PDPage pagina) {
        super(pagina);
        PDRectangle caixa = pagina.getCropBox();
        this.altura = caixa.getHeight();
        this.baseX = caixa.getLowerLeftX();
        this.baseY = caixa.getLowerLeftY();
    }

    /**
     * O grupo de cada linha de texto, a partir da altura do centro dela (de cima para baixo, na mesma origem do texto), ou
     * {@code null} se a página tem rotação. Os números começam em 1 e valem só nesta página.
     */
    static List<Integer> ler(PDPage pagina, List<Double> alturasDasLinhas) throws IOException {
        if (pagina.getRotation() % 360 != 0) {
            return null;
        }
        BordaLaranja borda = new BordaLaranja(pagina);
        borda.processPage(pagina);
        return borda.grupos(alturasDasLinhas);
    }

    private List<Integer> grupos(List<Double> ys) {
        List<Integer> saida = new ArrayList<>();
        int grupo = 0;
        boolean anterior = false;
        double yAnterior = 0;
        for (double y : ys) {
            if (!comLaterais(y)) {
                saida.add(0);
                anterior = false;
                continue;
            }
            if (!anterior || separadorEntre(yAnterior, y)) {
                grupo++;
            }
            saida.add(grupo);
            anterior = true;
            yAnterior = y;
        }
        return saida;
    }

    /** Há traço vertical laranja cobrindo a altura em duas posições bem separadas (as duas laterais). */
    private boolean comLaterais(double y) {
        Double esquerda = null;
        for (Segmento s : verticais) {
            if (y >= Math.min(s.y1, s.y2) - 1 && y <= Math.max(s.y1, s.y2) + 1) {
                if (esquerda == null) {
                    esquerda = s.x1;
                } else if (Math.abs(s.x1 - esquerda) >= LARGURA_MINIMA) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean separadorEntre(double de, double ate) {
        double menor = Math.min(de, ate);
        double maior = Math.max(de, ate);
        for (Segmento s : horizontais) {
            if (s.y1 > menor && s.y1 < maior) {
                return true;
            }
        }
        return false;
    }

    private static boolean laranja(int rgb) {
        int r = (rgb >> 16) & 0xFF;
        int g = (rgb >> 8) & 0xFF;
        int b = rgb & 0xFF;
        return r >= 225 && g >= 95 && g <= 160 && b >= 15 && b <= 90;
    }

    private void guardarSeLaranja() throws IOException {
        if (laranja(getGraphicsState().getStrokingColor().toRGB())) {
            for (Segmento s : caminho) {
                double dx = Math.abs(s.x1 - s.x2);
                double dy = Math.abs(s.y1 - s.y2);
                if (dx <= 0.75 && dy >= 1) {
                    verticais.add(s);
                } else if (dy <= 0.75 && dx >= LARGURA_MINIMA) {
                    horizontais.add(s);
                }
            }
        }
        caminho.clear();
    }

    /** Do espaço do PDF (origem embaixo) para o do texto (origem em cima, relativo à caixa de corte). */
    private Segmento segmento(Point2D de, Point2D ate) {
        return new Segmento(de.getX() - baseX, altura - (de.getY() - baseY), ate.getX() - baseX, altura - (ate.getY() - baseY));
    }

    @Override
    public void appendRectangle(Point2D p0, Point2D p1, Point2D p2, Point2D p3) {
        caminho.add(segmento(p0, p1));
        caminho.add(segmento(p1, p2));
        caminho.add(segmento(p2, p3));
        caminho.add(segmento(p3, p0));
    }

    @Override
    public void moveTo(float x, float y) {
        atual = new Point2D.Float(x, y);
        inicio = atual;
    }

    @Override
    public void lineTo(float x, float y) {
        Point2D.Float ate = new Point2D.Float(x, y);
        caminho.add(segmento(atual, ate));
        atual = ate;
    }

    @Override
    public void curveTo(float x1, float y1, float x2, float y2, float x3, float y3) {
        atual = new Point2D.Float(x3, y3);
    }

    @Override
    public Point2D getCurrentPoint() {
        return atual;
    }

    @Override
    public void closePath() {
        caminho.add(segmento(atual, inicio));
        atual = inicio;
    }

    @Override
    public void endPath() {
        caminho.clear();
    }

    @Override
    public void strokePath() throws IOException {
        guardarSeLaranja();
    }

    @Override
    public void fillAndStrokePath(int regra) throws IOException {
        guardarSeLaranja();
    }

    @Override
    public void fillPath(int regra) {
        caminho.clear();
    }

    @Override
    public void clip(int regra) {
        // não interessa
    }

    @Override
    public void drawImage(PDImage imagem) {
        // não interessa
    }

    @Override
    public void shadingFill(COSName sombreamento) {
        // não interessa
    }
}
