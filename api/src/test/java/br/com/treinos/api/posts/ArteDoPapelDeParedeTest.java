package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.TextoDaArte;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** O papel de parede parado: cinco estilos nos dois formatos, com e sem logo, sem recusar nome nenhum. Nomes fictícios. */
class ArteDoPapelDeParedeTest {

    private static final List<String> NOMES = List.of("Ux", "Consultoria de Treino e Alimentação Aurora do Vale Ltda",
            "João Ágil Força 🔥", "W".repeat(60), "🔥🔥", "");
    private static final List<String> CORES = List.of("#0F766E", "#FFF7AE", "#05071A");

    @Test
    void todoNomeViraDesenhoSemCorteELogoSoQuandoHa() {
        for (var modelo : ArteDaLogo.Modelo.values()) {
            for (var tela : ArteDoPapelDeParede.Tela.values()) {
                for (String nome : NOMES) {
                    for (boolean temLogo : new boolean[] {false, true}) {
                        Arte arte = ArteDoPapelDeParede.montar(modelo, tela, nome, "#0F766E", temLogo);
                        assertThat(arte.elementos().stream().filter(Arte.Logo.class::isInstance)).as("%s %s", modelo, tela)
                                .hasSize(temLogo ? 1 : 0).allSatisfy(logo -> {
                                    assertThat(logo.lugar().x()).isGreaterThanOrEqualTo(0);
                                    assertThat(logo.lugar().x() + logo.lugar().largura()).isLessThanOrEqualTo(arte.largura());
                                    assertThat(logo.lugar().y() + logo.lugar().altura()).isLessThanOrEqualTo(arte.altura());
                                });
                        assertThat(arte.elementos().stream().filter(Arte.Texto.class::isInstance).map(Arte.Texto.class::cast))
                                .allSatisfy(t -> assertThat(TextoDaArte.ajustar(t).cortado()).as("%s %s %s", modelo, tela, nome).isFalse());
                    }
                }
            }
        }
    }

    @Test
    void oNomeDaConsultoriaEAInicialAparecemSemOQueAFonteNaoEscreve() {
        assertThat(textos(ArteDaLogo.Modelo.IMPACTO, "Aurora 🔥")).containsExactly("AURORA");
        assertThat(textos(ArteDaLogo.Modelo.ELEGANTE, "🔥 aurora")).containsExactly("A");
        assertThat(textos(ArteDaLogo.Modelo.ELEGANTE, "🔥")).isEmpty();
    }

    @Test
    void oPngSaiNoTamanhoDaTelaComFundoOpacoEComALogo() throws Exception {
        BufferedImage logo = new BufferedImage(400, 200, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = logo.createGraphics();
        g.setColor(Color.RED);
        g.fillRect(0, 0, 400, 200);
        g.dispose();
        for (var modelo : ArteDaLogo.Modelo.values()) {
            for (var tela : ArteDoPapelDeParede.Tela.values()) {
                for (String cor : CORES) {
                    Arte arte = ArteDoPapelDeParede.montar(modelo, tela, "Aurora", cor, true);
                    byte[] png = RenderizadorDeArte.png(arte, false, logo);
                    BufferedImage imagem = ImageIO.read(new ByteArrayInputStream(png));
                    assertThat(imagem.getWidth()).isEqualTo(arte.largura());
                    assertThat(imagem.getHeight()).isEqualTo(arte.altura());
                    assertThat(imagem.getColorModel().hasAlpha()).isFalse();
                    // Cabe no que um aparelho baixa sem pensar.
                    assertThat(png.length).as("%s %s %s", modelo, tela, cor).isLessThan(3 * 1024 * 1024);
                    var lugar = arte.elementos().stream().filter(Arte.Logo.class::isInstance).findFirst().orElseThrow().lugar();
                    assertThat(imagem.getRGB(lugar.x() + lugar.largura() / 2, lugar.y() + lugar.altura() / 2)).isEqualTo(Color.RED.getRGB());
                }
            }
        }
    }

    private static List<String> textos(ArteDaLogo.Modelo modelo, String nome) {
        return ArteDoPapelDeParede.montar(modelo, ArteDoPapelDeParede.Tela.COMPUTADOR, nome, "#0F766E", false).elementos().stream()
                .filter(Arte.Texto.class::isInstance).map(e -> ((Arte.Texto) e).texto()).toList();
    }
}
