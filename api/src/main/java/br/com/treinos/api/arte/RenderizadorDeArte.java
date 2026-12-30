package br.com.treinos.api.arte;

import br.com.treinos.api.fotos.JpegSemMetadados;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.MultipleGradientPaint;
import java.awt.RadialGradientPaint;
import java.awt.RenderingHints;
import java.awt.TexturePaint;
import java.awt.geom.AffineTransform;
import java.awt.geom.Path2D;
import java.awt.geom.Point2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.List;

/**
 * Desenha uma {@link Arte} e devolve o JPEG pronto para sair do app, sem nenhum metadado. Não grava nada, não lê o banco e não
 * confere permissão nem autorização de uso de imagem: isso é de quem chama, antes. A prévia do app usa a mesma descrição.
 */
public final class RenderizadorDeArte {

    private static final float QUALIDADE = 0.9f;
    /** Preto a 55% sobre o desfoque: a letra e a logo claras se leem até sobre foto branca. Espelhado no app (`PreviaDaArte`). */
    private static final Color SOMBRA_DO_DESFOQUE = new Color(0, 0, 0, 140);

    private RenderizadorDeArte() {
    }

    /**
     * @param fotos na ordem dos índices de {@link Arte.Foto}
     * @param logo  {@code null} quando a arte não tem {@link Arte.Logo}
     */
    public static byte[] jpeg(Arte arte, List<FotoDaArte> fotos, BufferedImage logo) {
        BufferedImage quadro = new BufferedImage(arte.largura(), arte.altura(), BufferedImage.TYPE_INT_RGB);
        desenhar(quadro, arte, fotos, logo, true);
        return comprimir(quadro);
    }

    /**
     * PNG sem metadado, para o desenho sem foto (a logo montada e o papel de parede); com {@code semFundo}, o que ele não cobre
     * fica transparente.
     *
     * @param logo {@code null} quando a arte não tem {@link Arte.Logo}
     */
    public static byte[] png(Arte arte, boolean semFundo, BufferedImage logo) {
        BufferedImage quadro = new BufferedImage(arte.largura(), arte.altura(),
                semFundo ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
        desenhar(quadro, arte, List.of(), logo, !semFundo);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try {
            if (!ImageIO.write(quadro, "png", saida)) {
                throw FotoDaArte.imagemInvalida();
            }
        } catch (IOException e) {
            throw FotoDaArte.imagemInvalida();
        }
        return saida.toByteArray();
    }

    private static void desenhar(BufferedImage quadro, Arte arte, List<FotoDaArte> fotos, BufferedImage logo, boolean comFundo) {
        Graphics2D g = quadro.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
            g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
            if (comFundo) {
                g.setColor(Color.decode(arte.fundo()));
                g.fillRect(0, 0, arte.largura(), arte.altura());
            }
            for (Arte.Elemento elemento : arte.elementos()) {
                switch (elemento) {
                    case Arte.Forma f -> {
                        g.setColor(Color.decode(f.cor()));
                        g.fill(arredondado(f.lugar(), f.raio()));
                    }
                    case Arte.Halo h -> desenharHalo(g, h);
                    case Arte.Foto f -> desenharFoto(g, f, fotos.get(f.indice()));
                    case Arte.Desfoque d -> {
                        Retangulo l = d.lugar();
                        g.drawImage(fotos.get(d.indice()).desfocada(l.largura(), l.altura()), l.x(), l.y(), null);
                        g.setColor(SOMBRA_DO_DESFOQUE);
                        g.fillRect(l.x(), l.y(), l.largura(), l.altura());
                    }
                    case Arte.Logo l -> desenharLogo(g, l, logo);
                    case Arte.Texto t -> escrever(g, t);
                    case Arte.Traco t -> tracar(g, t);
                }
            }
        } finally {
            g.dispose();
        }
    }

    private static RoundRectangle2D arredondado(Retangulo l, int raio) {
        return new RoundRectangle2D.Double(l.x(), l.y(), l.largura(), l.altura(), raio * 2.0, raio * 2.0);
    }

    private static Color comOpacidade(Color cor, int porCento) {
        return new Color(cor.getRed(), cor.getGreen(), cor.getBlue(), Math.round(porCento * 255 / 100f));
    }

    /** As paradas do degradê são as da prévia ({@code PreviaDaArte}): cheio no meio, 40% disso na metade do caminho, nada na borda. */
    private static void desenharHalo(Graphics2D g, Arte.Halo h) {
        Retangulo l = h.lugar();
        Color cor = Color.decode(h.cor());
        Point2D meio = new Point2D.Double(0.5, 0.5);
        // Num quadrado de lado 1 levado até o lugar: o círculo vira a elipse dele.
        g.setPaint(new RadialGradientPaint(meio, 0.5f, meio, new float[] {0f, 0.5f, 1f},
                new Color[] {comOpacidade(cor, h.opacidade()), comOpacidade(cor, h.opacidade() * 2 / 5), comOpacidade(cor, 0)},
                MultipleGradientPaint.CycleMethod.NO_CYCLE, MultipleGradientPaint.ColorSpaceType.SRGB,
                new AffineTransform(l.largura(), 0, 0, l.altura(), l.x(), l.y())));
        g.fillRect(l.x(), l.y(), l.largura(), l.altura());
    }

    private static void desenharFoto(Graphics2D g, Arte.Foto f, FotoDaArte foto) {
        Retangulo l = f.lugar();
        BufferedImage pronta = foto.noLugar(l.largura(), l.altura());
        if (f.raio() == 0) {
            g.drawImage(pronta, l.x(), l.y(), null);
            return;
        }
        // Textura, e não recorte (`clip`): o canto do clip sai serrilhado no Java2D.
        g.setPaint(new TexturePaint(pronta, new Rectangle2D.Double(l.x(), l.y(), l.largura(), l.altura())));
        g.fill(arredondado(l, f.raio()));
    }

    private static void desenharLogo(Graphics2D g, Arte.Logo elemento, BufferedImage logo) {
        Retangulo l = elemento.lugar();
        double escala = Math.min(l.largura() / (double) logo.getWidth(), l.altura() / (double) logo.getHeight());
        int largura = (int) Math.max(1, Math.round(logo.getWidth() * escala));
        int altura = (int) Math.max(1, Math.round(logo.getHeight() * escala));
        // De metade em metade: a redução direta de uma logo grande perde os traços finos.
        BufferedImage atual = logo;
        while (atual.getWidth() > largura * 2 && atual.getHeight() > altura * 2) {
            BufferedImage metade = new BufferedImage(atual.getWidth() / 2, atual.getHeight() / 2, BufferedImage.TYPE_INT_ARGB);
            Graphics2D m = metade.createGraphics();
            m.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            m.drawImage(atual, 0, 0, metade.getWidth(), metade.getHeight(), null);
            m.dispose();
            atual = metade;
        }
        int sobra = l.largura() - largura;
        int x = l.x() + (elemento.alinhar() == Arte.Alinhamento.ESQUERDA ? 0 : elemento.alinhar() == Arte.Alinhamento.DIREITA ? sobra : sobra / 2);
        g.drawImage(atual, x, l.y() + (l.altura() - altura) / 2, largura, altura, null);
    }

    private static void escrever(Graphics2D g, Arte.Texto t) {
        TextoDaArte.Resultado r = TextoDaArte.ajustar(t);
        Font fonte = t.fonte().fonte().deriveFont((float) r.tamanho());
        Path2D contorno = new Path2D.Double();
        for (TextoDaArte.Linha linha : r.linhas()) {
            double sobra = t.lugar().largura() - t.fonte().largura(linha.texto()) * r.tamanho() / 1000.0;
            double x = t.lugar().x() + (t.alinhar() == Arte.Alinhamento.ESQUERDA ? 0
                    : t.alinhar() == Arte.Alinhamento.DIREITA ? sobra : sobra / 2);
            // Pelo contorno das letras: sem o ajuste à grade de pixels, que muda a largura de cada letra.
            contorno.append(fonte.createGlyphVector(g.getFontRenderContext(), linha.texto()).getOutline((float) x, (float) linha.base()),
                    false);
        }
        brilhar(g, contorno, t.brilho(), 0);
        g.setColor(Color.decode(t.cor()));
        g.fill(contorno);
    }

    private static void tracar(Graphics2D g, Arte.Traco t) {
        Path2D caminho = new Path2D.Double();
        for (Arte.Ponto p : t.pontos()) {
            double x = t.lugar().x() + p.x();
            double y = t.lugar().y() + p.y();
            if (caminho.getCurrentPoint() == null) {
                caminho.moveTo(x, y);
            } else {
                caminho.lineTo(x, y);
            }
        }
        if (t.cheio()) {
            caminho.closePath();
        }
        brilhar(g, caminho, t.brilho(), t.espessura());
        g.setColor(Color.decode(t.cor()));
        if (t.cheio()) {
            g.fill(caminho);
        }
        if (t.espessura() > 0) {
            g.setStroke(new BasicStroke(t.espessura(), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.draw(caminho);
        }
    }

    /** Os contornos do brilho, do mais largo ao mais fino, para além da {@code espessura} que o desenho já tem. */
    private static void brilhar(Graphics2D g, Path2D desenho, Arte.Brilho b, int espessura) {
        if (b == null) {
            return;
        }
        g.setColor(comOpacidade(Color.decode(b.cor()), b.opacidade()));
        for (int i = b.camadas(); i > 0; i--) {
            g.setStroke(new BasicStroke(espessura + 2f * b.raio() * i / b.camadas(), BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
            g.draw(desenho);
        }
    }

    /** JPEG sem metadados. */
    static byte[] comprimir(BufferedImage imagem) {
        Iterator<ImageWriter> escritores = ImageIO.getImageWritersByFormatName("jpeg");
        if (!escritores.hasNext()) {
            throw FotoDaArte.imagemInvalida();
        }
        ImageWriter escritor = escritores.next();
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (MemoryCacheImageOutputStream fluxo = new MemoryCacheImageOutputStream(saida)) {
            escritor.setOutput(fluxo);
            ImageWriteParam parametros = escritor.getDefaultWriteParam();
            parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            parametros.setCompressionQuality(QUALIDADE);
            escritor.write(null, new IIOImage(imagem, null, null), parametros);
        } catch (IOException e) {
            throw FotoDaArte.imagemInvalida();
        } finally {
            escritor.dispose();
        }
        return JpegSemMetadados.limpar(saida.toByteArray());
    }
}
