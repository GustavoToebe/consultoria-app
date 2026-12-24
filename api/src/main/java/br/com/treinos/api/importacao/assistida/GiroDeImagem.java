package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.fotos.JpegSemMetadados;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Gira 90° no sentido horário uma página fotografada de lado. A imagem já passou pela conferência do envio (formato,
 * tamanho de até 4096 px e sem metadados); o resultado sai em JPG dentro do teto do arquivo, ou em PNG se era PNG.
 */
final class GiroDeImagem {

    private static final float[] QUALIDADES = {0.9f, 0.75f, 0.6f, 0.45f};
    private static final long PIXELS_MAXIMOS = 16_000_000;
    /** Cada giro segura dois bitmaps (até 128 MB) e um processador: até dois por vez, como no {@code JpegDoMural}. */
    static final Semaphore GIRANDO = new Semaphore(Math.clamp(Runtime.getRuntime().availableProcessors() - 1, 1, 2), true);
    private static final int ESPERA_EM_SEGUNDOS = 2;

    private GiroDeImagem() {
    }

    static byte[] girar(byte[] bytes, String formato, int teto) {
        // Cada varredura do JPEG progressivo passa pela imagem toda de novo.
        if ("JPG".equals(formato) && JpegSemMetadados.varreduras(bytes) > JpegSemMetadados.VARREDURAS_MAXIMAS) {
            throw recusa();
        }
        pegarVaga();
        try {
            conferirTamanho(bytes);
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
        } finally {
            GIRANDO.release();
        }
    }

    /** A dimensão pelo cabeçalho, antes de decodificar. */
    private static void conferirTamanho(byte[] bytes) throws IOException {
        try (ImageInputStream entrada = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> leitores = ImageIO.getImageReaders(entrada);
            if (!leitores.hasNext()) {
                throw recusa();
            }
            ImageReader leitor = leitores.next();
            try {
                leitor.setInput(entrada, true, true);
                if ((long) leitor.getWidth(0) * leitor.getHeight(0) > PIXELS_MAXIMOS) {
                    throw recusa();
                }
            } finally {
                leitor.dispose();
            }
        }
    }

    private static void pegarVaga() {
        try {
            if (GIRANDO.tryAcquire(ESPERA_EM_SEGUNDOS, TimeUnit.SECONDS)) {
                return;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        throw new ConflictException("Há muitas imagens sendo giradas agora. Tente de novo em instantes.", "GIRO_OCUPADO");
    }

    private static BadRequestException recusa() {
        return new BadRequestException("Não deu para girar esta imagem. Troque a página por outra foto.",
                "IMAGEM_NAO_GIRADA");
    }
}
