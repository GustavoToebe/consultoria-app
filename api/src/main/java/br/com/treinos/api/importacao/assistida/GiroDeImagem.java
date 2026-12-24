package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

/**
 * Gira 90° no sentido horário uma página fotografada de lado. A imagem já passou pela conferência do envio (formato,
 * tamanho de até 4096 px e sem metadados); o resultado sai em JPG dentro do teto do arquivo, ou em PNG se era PNG.
 */
final class GiroDeImagem {

    private static final float[] QUALIDADES = {0.9f, 0.75f, 0.6f, 0.45f};

    private GiroDeImagem() {
    }

    static byte[] girar(byte[] bytes, String formato, int teto) {
        try {
            BufferedImage origem = ImageIO.read(new ByteArrayInputStream(bytes));
            if (origem == null) {
                throw recusa();
            }
            boolean png = "PNG".equals(formato);
            BufferedImage girada = new BufferedImage(origem.getHeight(), origem.getWidth(),
                    png ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
            Graphics2D g = girada.createGraphics();
            try {
                if (!png) {
                    g.setColor(Color.WHITE);
                    g.fillRect(0, 0, girada.getWidth(), girada.getHeight());
                }
                g.translate(girada.getWidth(), 0);
                g.rotate(Math.PI / 2);
                g.drawImage(origem, 0, 0, null);
            } finally {
                g.dispose();
            }
            if (png) {
                ByteArrayOutputStream saida = new ByteArrayOutputStream();
                ImageIO.write(girada, "png", saida);
                if (saida.size() <= teto) {
                    return saida.toByteArray();
                }
                throw recusa();
            }
            ImageWriter escritor = ImageIO.getImageWritersByFormatName("jpg").next();
            try {
                for (float qualidade : QUALIDADES) {
                    ByteArrayOutputStream saida = new ByteArrayOutputStream();
                    try (ImageOutputStream fluxo = ImageIO.createImageOutputStream(saida)) {
                        escritor.setOutput(fluxo);
                        ImageWriteParam parametros = escritor.getDefaultWriteParam();
                        parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                        parametros.setCompressionQuality(qualidade);
                        escritor.write(null, new IIOImage(girada, null, null), parametros);
                    }
                    if (saida.size() <= teto) {
                        return saida.toByteArray();
                    }
                }
                throw recusa();
            } finally {
                escritor.dispose();
            }
        } catch (IOException e) {
            throw recusa();
        }
    }

    private static BadRequestException recusa() {
        return new BadRequestException("Não deu para girar esta imagem. Troque a página por outra foto.",
                "IMAGEM_NAO_GIRADA");
    }
}
