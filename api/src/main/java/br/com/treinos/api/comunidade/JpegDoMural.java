package br.com.treinos.api.comunidade;

import br.com.plataforma.comum.web.BadRequestException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Medida e versão reduzida das fotos do mural. Só fluxos em memória (nenhum arquivo temporário com foto de aluno). A entrada
 * já passou pelo {@code JpegSemMetadados} no envio, que limita o lado a 1600 px.
 */
final class JpegDoMural {

    static final Set<Integer> LARGURAS = Set.of(480, 800, 1200);

    /**
     * Cada redução segura o bitmap inteiro (uns 8 MB no maior aceito) e um processador: até duas por vez, sempre deixando um
     * processador livre. Sem vaga em {@code ESPERA_EM_SEGUNDOS}, vai o original: a requisição não fica presa.
     */
    static final Semaphore REDUZINDO = new Semaphore(Math.clamp(Runtime.getRuntime().availableProcessors() - 1, 1, 2), true);
    private static final int ESPERA_EM_SEGUNDOS = 2;

    /** Cada varredura obriga o decodificador a passar pela imagem toda; o progressivo comum tem umas 10. */
    private static final int VARREDURAS_MAXIMAS = 30;

    record Medida(Integer largura, Integer altura) {
    }

    private JpegDoMural() {
    }

    /** Só o cabeçalho, sem decodificar; imagem que o leitor não entende fica sem medida. */
    static Medida medida(byte[] jpeg) {
        try (ImageInputStream entrada = new MemoryCacheImageInputStream(new ByteArrayInputStream(jpeg))) {
            ImageReader leitor = ImageIO.getImageReaders(entrada).next();
            try {
                leitor.setInput(entrada, true, true);
                return new Medida(leitor.getWidth(0), leitor.getHeight(0));
            } finally {
                leitor.dispose();
            }
        } catch (IOException | RuntimeException e) {
            return new Medida(null, null);
        }
    }

    /** As duas rotas da foto (equipe e aluno): recusa a largura antes de ler e reduz fora da transação, sem segurar conexão do banco. */
    static byte[] naLargura(Integer largura, Supplier<byte[]> ler) {
        if (largura != null && !LARGURAS.contains(largura)) {
            throw new BadRequestException("Largura não aceita: use 480, 800 ou 1200.", "LARGURA_INVALIDA");
        }
        byte[] jpeg = ler.get();
        return largura == null ? jpeg : reduzir(jpeg, largura);
    }

    /**
     * JPEG com a largura pedida e a mesma proporção. Devolve o original se ele já não é mais largo, se o leitor não o
     * decodifica (CMYK), se tem varreduras demais ou se não houve vaga. shortcut: reduz a cada pedido (a resposta é no-store); guardar as versões prontas se a CPU pesar.
     */
    static byte[] reduzir(byte[] jpeg, int largura) {
        Integer original = medida(jpeg).largura();
        if (original == null || original <= largura || varreduras(jpeg) > VARREDURAS_MAXIMAS || !pegarVaga()) {
            return jpeg;
        }
        try {
            // ImageIO.read fecha o fluxo que recebe: fechar de novo lança, por isso aqui não há try-with-resources.
            BufferedImage imagem = ImageIO.read(new MemoryCacheImageInputStream(new ByteArrayInputStream(jpeg)));
            int altura = Math.max(1, (int) Math.round(imagem.getHeight() * (double) largura / imagem.getWidth()));
            // Pela metade até chegar: um salto só, com interpolação bilinear, serrilha a foto.
            do {
                int l = Math.max(largura, imagem.getWidth() / 2);
                int a = Math.max(altura, imagem.getHeight() / 2);
                BufferedImage menor = new BufferedImage(l, a, BufferedImage.TYPE_INT_RGB);
                Graphics2D g = menor.createGraphics();
                g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                g.drawImage(imagem, 0, 0, l, a, null);
                g.dispose();
                imagem = menor;
            } while (imagem.getWidth() > largura);
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            try (MemoryCacheImageOutputStream fluxo = new MemoryCacheImageOutputStream(saida)) {
                ImageIO.write(imagem, "jpg", fluxo);
            }
            return saida.toByteArray();
        } catch (IOException | RuntimeException e) {
            return jpeg;
        } finally {
            REDUZINDO.release();
        }
    }

    /** Marcadores SOS (FF DA). Nos dados de varredura o FF vem sempre seguido de 00 ou de reinício, então não se confunde. */
    private static int varreduras(byte[] jpeg) {
        int total = 0;
        for (int i = 0; i + 1 < jpeg.length; i++) {
            if (jpeg[i] == (byte) 0xFF && jpeg[i + 1] == (byte) 0xDA) {
                total++;
            }
        }
        return total;
    }

    private static boolean pegarVaga() {
        try {
            return REDUZINDO.tryAcquire(ESPERA_EM_SEGUNDOS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
