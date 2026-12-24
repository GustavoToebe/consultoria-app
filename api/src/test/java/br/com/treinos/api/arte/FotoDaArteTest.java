package br.com.treinos.api.arte;

import br.com.treinos.api.arte.FotoDaArte.Alvo;
import br.com.treinos.api.fotos.ComparacaoDeFotosService;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Decodificação das fotos de uma arte, sem Spring e sem bucket: só quadrados coloridos. */
class FotoDaArteTest {

    @Test
    void fotoMuitoMaiorQueOQuadroEDecodificadaReduzidaMasAindaCobreOLugar() {
        byte[] jpeg = FotosDeTeste.jpeg(Color.BLUE, 4000, false);
        var stories = new Retangulo(0, 0, 1080, 1920);

        BufferedImage imagem = FotoDaArte.decodificar(jpeg, List.of(new Alvo(stories.largura(), stories.altura())));

        assertThat(imagem.getWidth()).isLessThan(4000);
        assertThat(imagem.getHeight()).isLessThan(4000);
        // O recorte que cobre o lugar continua com pelo menos o tamanho dele: nada é ampliado depois.
        assertThat(imagem.getHeight()).isGreaterThanOrEqualTo(stories.altura());
        assertThat(imagem.getWidth() * stories.altura() / (double) imagem.getHeight()).isGreaterThanOrEqualTo(stories.largura());
    }

    @Test
    void jpegProgressivoTambemEDecodificadoReduzido() {
        byte[] jpeg = FotosDeTeste.jpeg(Color.ORANGE, 4000, true);
        var stories = new Retangulo(0, 0, 1080, 1920);

        BufferedImage imagem = FotoDaArte.decodificar(jpeg, List.of(new Alvo(stories.largura(), stories.altura())));

        assertThat(imagem.getWidth()).isLessThan(4000);
        assertThat(imagem.getHeight()).isGreaterThanOrEqualTo(stories.altura());
        assertThat(imagem.getWidth()).isGreaterThanOrEqualTo(stories.largura());
    }

    @Test
    void oMaiorAlvoDecideEFotoPequenaFicaComoEstava() {
        byte[] grande = FotosDeTeste.jpeg(Color.GREEN, 3000, false);
        BufferedImage pequeno = FotoDaArte.decodificar(grande, List.of(new Alvo(200, 200)));
        BufferedImage dois = FotoDaArte.decodificar(grande, List.of(new Alvo(200, 200), new Alvo(1500, 1500)));
        assertThat(pequeno.getWidth()).isLessThan(dois.getWidth());
        assertThat(dois.getWidth()).isGreaterThanOrEqualTo(1500);

        byte[] miudo = FotosDeTeste.jpeg(Color.RED, 64, false);
        BufferedImage inteira = FotoDaArte.decodificar(miudo, List.of(new Alvo(540, 1920)));
        assertThat(inteira.getWidth()).isEqualTo(64);
        assertThat(inteira.getHeight()).isEqualTo(64);
    }

    @Test
    void girarEmAnguloRetoSoMudaOsPixelsDeLugar() {
        BufferedImage foto = FotosDeTeste.quadrantes(4, 6);
        assertThat(FotoDaArte.girar(foto, 0)).isSameAs(foto);

        BufferedImage noventa = FotoDaArte.girar(foto, 90);
        assertThat(noventa.getWidth()).isEqualTo(6);
        assertThat(noventa.getHeight()).isEqualTo(4);
        assertThat(new Color(noventa.getRGB(0, 0))).isEqualTo(Color.BLUE);
        assertThat(new Color(noventa.getRGB(5, 0))).isEqualTo(Color.RED);
        assertThat(new Color(noventa.getRGB(0, 3))).isEqualTo(Color.YELLOW);
        assertThat(new Color(noventa.getRGB(5, 3))).isEqualTo(Color.GREEN);

        BufferedImage cento = FotoDaArte.girar(foto, 180);
        assertThat(cento.getWidth()).isEqualTo(4);
        assertThat(new Color(cento.getRGB(0, 0))).isEqualTo(Color.YELLOW);
        assertThat(new Color(cento.getRGB(3, 5))).isEqualTo(Color.RED);

        BufferedImage duzentos = FotoDaArte.girar(foto, 270);
        assertThat(duzentos.getWidth()).isEqualTo(6);
        assertThat(new Color(duzentos.getRGB(0, 0))).isEqualTo(Color.GREEN);
        assertThat(new Color(duzentos.getRGB(0, 3))).isEqualTo(Color.RED);
    }

    @Test
    void bytesQueNaoSaoImagemViramImagemInvalida() {
        assertThatThrownBy(() -> FotoDaArte.decodificar(new byte[] {1, 2, 3, 4}, List.of(new Alvo(100, 100))))
                .isInstanceOf(ValidacaoException.class);
    }

    @Test
    void imageIoNaoGravaArquivoTemporarioParaOStream() throws Exception {
        // Dado de aluno não vai para o disco: o cache do ImageIO (padrão do JDK) cria arquivo temporário. Quem o desliga é a carga deste bean.
        Class.forName(ComparacaoDeFotosService.class.getName(), true, getClass().getClassLoader());
        assertThat(ImageIO.getUseCache()).isFalse();
    }
}
