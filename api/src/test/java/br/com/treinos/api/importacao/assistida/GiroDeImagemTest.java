package br.com.treinos.api.importacao.assistida;

import br.com.plataforma.comum.web.BadRequestException;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GiroDeImagemTest {

    @Test
    void giraNoSentidoHorarioEMantemOFormato() throws IOException {
        for (String formato : new String[]{"JPG", "PNG"}) {
            BufferedImage origem = new BufferedImage(40, 20, BufferedImage.TYPE_INT_RGB);
            // Um quadrado vermelho no canto de cima à esquerda vai para o de cima à direita.
            var g = origem.createGraphics();
            g.setColor(java.awt.Color.RED);
            g.fillRect(0, 0, 10, 10);
            g.dispose();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            ImageIO.write(origem, formato.toLowerCase(java.util.Locale.ROOT), bytes);

            BufferedImage girada = ImageIO.read(new ByteArrayInputStream(
                    GiroDeImagem.girar(bytes.toByteArray(), formato, 900_000)));

            assertThat(girada.getWidth()).isEqualTo(20);
            assertThat(girada.getHeight()).isEqualTo(40);
            assertThat((girada.getRGB(15, 4) >> 16) & 0xff).isGreaterThan(200);
            assertThat((girada.getRGB(4, 4) >> 16) & 0xff).isLessThan(60);
        }
    }

    @Test
    void recusaOQueNaoEImagemEOQuePassaDoTeto() throws IOException {
        assertThatThrownBy(() -> GiroDeImagem.girar(new byte[]{1, 2, 3}, "JPG", 900_000)).isInstanceOf(BadRequestException.class);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(40, 20, BufferedImage.TYPE_INT_RGB), "png", bytes);
        assertThatThrownBy(() -> GiroDeImagem.girar(bytes.toByteArray(), "PNG", 10)).isInstanceOf(BadRequestException.class);
    }

    @Test
    void recusaAcimaDe16MpEComVarredurasDemaisESemVaga() throws IOException {
        ByteArrayOutputStream grande = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4001, 4000, BufferedImage.TYPE_BYTE_BINARY), "png", grande);
        assertThatThrownBy(() -> GiroDeImagem.girar(grande.toByteArray(), "PNG", 900_000))
                .isInstanceOf(BadRequestException.class);

        ByteArrayOutputStream pequeno = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(40, 20, BufferedImage.TYPE_INT_RGB), "jpg", pequeno);
        byte[] jpeg = pequeno.toByteArray();
        for (int i = 0; i < 31; i++) {
            pequeno.write(0xFF);
            pequeno.write(0xDA);
        }
        assertThatThrownBy(() -> GiroDeImagem.girar(pequeno.toByteArray(), "JPG", 900_000))
                .isInstanceOf(BadRequestException.class);

        int vagas = GiroDeImagem.GIRANDO.drainPermits();
        try {
            assertThatThrownBy(() -> GiroDeImagem.girar(jpeg, "JPG", 900_000))
                    .isInstanceOf(br.com.plataforma.comum.web.ConflictException.class);
        } finally {
            GiroDeImagem.GIRANDO.release(vagas);
        }
    }
}
