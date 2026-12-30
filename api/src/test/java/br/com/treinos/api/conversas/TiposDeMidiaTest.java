package br.com.treinos.api.conversas;

import br.com.treinos.api.fotos.FotosDeTeste;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** O que o WhatsApp aceita, a conferência do começo do arquivo e os metadados que saem das imagens. */
class TiposDeMidiaTest {

    private static final String MARCA = "local-ficticio-da-foto";

    private static byte[] png(String... blocos) {
        ByteArrayOutputStream s = new ByteArrayOutputStream();
        s.writeBytes(new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A});
        for (String nome : blocos) {
            byte[] dados = nome.equals("IEND") ? new byte[0] : MARCA.concat(nome).getBytes(StandardCharsets.US_ASCII);
            s.writeBytes(ByteBuffer.allocate(4).putInt(dados.length).array());
            s.writeBytes(nome.getBytes(StandardCharsets.US_ASCII));
            s.writeBytes(dados);
            s.writeBytes(new byte[4]);
        }
        return s.toByteArray();
    }

    private static String texto(byte[] b) {
        return new String(b, StandardCharsets.ISO_8859_1);
    }

    @Test
    void soOsTiposDaMetaSemParametros() {
        assertThat(TiposDeMidia.limpo("Audio/OGG; codecs=opus")).isEqualTo("audio/ogg");
        assertThat(TiposDeMidia.paraEnviar("application/pdf").tipo()).isEqualTo(ConversasDtos.Tipo.DOCUMENTO);
        assertThat(TiposDeMidia.paraEnviar("application/zip")).isNull();
        assertThat(TiposDeMidia.paraEnviar("image/webp")).isNull(); // só chega
        assertThat(TiposDeMidia.guardaRecebido("image/webp")).isTrue();
    }

    @Test
    void recusaOQueNaoComecaComoOTipoDiz() {
        byte[] texto = "<html>nada</html>".getBytes(StandardCharsets.US_ASCII);
        for (String mime : new String[] {"image/jpeg", "image/png", "video/mp4", "audio/ogg", "application/pdf",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}) {
            assertThatThrownBy(() -> TiposDeMidia.conferir(mime, texto)).isInstanceOf(IllegalArgumentException.class);
        }
        assertThatThrownBy(() -> TiposDeMidia.conferir("application/zip", new byte[] {'P', 'K', 3, 4}))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(TiposDeMidia.conferir("text/plain", texto)).isEqualTo(texto);
        byte[] cortada = Arrays.copyOf(FotosDeTeste.jpeg(Color.RED), 20);
        assertThatThrownBy(() -> TiposDeMidia.conferir("image/jpeg", cortada)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void tiraOsMetadadosDaImagem() {
        byte[] jpeg = TiposDeMidia.conferir("image/jpeg", FotosDeTeste.comMetadados(FotosDeTeste.jpeg(Color.RED)));
        assertThat(texto(jpeg)).doesNotContain(FotosDeTeste.MARCA_EXIF);

        byte[] png = TiposDeMidia.conferir("image/png", png("IHDR", "eXIf", "tEXt", "IDAT", "IEND"));
        assertThat(texto(png)).contains("IHDR", "IDAT", "IEND").doesNotContain("eXIf", "tEXt", MARCA + "eXIf");
        assertThatThrownBy(() -> TiposDeMidia.conferir("image/png", png("IHDR", "IDAT")))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
