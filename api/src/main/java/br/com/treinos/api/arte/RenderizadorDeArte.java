package br.com.treinos.api.arte;

import br.com.treinos.api.fotos.JpegSemMetadados;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.TexturePaint;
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
        Graphics2D g = quadro.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
            g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
            g.setColor(Color.decode(arte.fundo()));
            g.fillRect(0, 0, arte.largura(), arte.altura());
            for (Arte.Elemento elemento : arte.elementos()) {
                switch (elemento) {
                    case Arte.Forma f -> {
                        g.setColor(Color.decode(f.cor()));
                        g.fill(arredondado(f.lugar(), f.raio()));
                    }
                    case Arte.Foto f -> desenharFoto(g, f, fotos.get(f.indice()));
                    case Arte.Desfoque d -> {
                        Retangulo l = d.lugar();
                        g.drawImage(fotos.get(d.indice()).desfocada(l.largura(), l.altura()), l.x(), l.y(), null);
                        g.setColor(SOMBRA_DO_DESFOQUE);
                        g.fillRect(l.x(), l.y(), l.largura(), l.altura());
                    }
                    case Arte.Logo l -> desenharLogo(g, l, logo);
                    case Arte.Texto t -> escrever(g, t);
                }
            }
        } finally {
            g.dispose();
        }
        return comprimir(quadro);
    }

    private static RoundRectangle2D arredondado(Retangulo l, int raio) {
        return new RoundRectangle2D.Double(l.x(), l.y(), l.largura(), l.altura(), raio * 2.0, raio * 2.0);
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
        g.setColor(Color.decode(t.cor()));
        for (TextoDaArte.Linha linha : r.linhas()) {
            double sobra = t.lugar().largura() - t.fonte().largura(linha.texto()) * r.tamanho() / 1000.0;
            double x = t.lugar().x() + (t.alinhar() == Arte.Alinhamento.ESQUERDA ? 0
                    : t.alinhar() == Arte.Alinhamento.DIREITA ? sobra : sobra / 2);
            // Pelo contorno das letras: sem o ajuste à grade de pixels, que muda a largura de cada letra.
            g.fill(fonte.createGlyphVector(g.getFontRenderContext(), linha.texto()).getOutline((float) x, (float) linha.base()));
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
