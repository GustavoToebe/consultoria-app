package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.TextoDaArte;
import br.com.treinos.api.consultoria.MarcaService;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** A logo montada com o nome: sem corte, dentro dos limites da rota da logo e com o fundo certo. Nomes fictícios. */
class ArteDaLogoTest {

    private static final List<String> NOMES = List.of("Ux", "Consultoria de Treino e Alimentação Aurora do Vale Ltda",
            "João Ágil Força", "Silva & Conceição", "Supercalifragilisticoespialidoso");
    /** Amarelo muito claro e azul quase preto: os extremos da cor da marca. */
    private static final List<String> CORES = List.of("#0F766E", "#FFF7AE", "#05071A");

    @Test
    void todosOsNomesSaemInteirosEmAteDuasLinhasNosCincoModelos() {
        for (var modelo : ArteDaLogo.Modelo.values()) {
            for (var variante : ArteDaLogo.Variante.values()) {
                for (String nome : NOMES) {
                    Arte arte = ArteDaLogo.montar(modelo, variante, nome, "#0F766E").arte();
                    assertThat(arte.elementos().stream().filter(Arte.Texto.class::isInstance).map(Arte.Texto.class::cast))
                            .as("%s %s %s", modelo, variante, nome).isNotEmpty().allSatisfy(t -> {
                                var r = TextoDaArte.ajustar(t);
                                assertThat(r.cortado()).isFalse();
                                assertThat(r.linhas().size()).isLessThanOrEqualTo(2);
                            });
                    assertThat(arte.elementos()).allSatisfy(e -> {
                        assertThat(e.lugar().x()).isGreaterThanOrEqualTo(0);
                        assertThat(e.lugar().y()).isGreaterThanOrEqualTo(0);
                        assertThat(e.lugar().x() + e.lugar().largura()).isLessThanOrEqualTo(arte.largura());
                        assertThat(e.lugar().y() + e.lugar().altura()).isLessThanOrEqualTo(arte.altura());
                    });
                }
            }
        }
    }

    @Test
    void oPngCabeNaRotaDaLogoEOTransparenteNaoTemFundo() throws Exception {
        for (var modelo : ArteDaLogo.Modelo.values()) {
            for (String cor : CORES) {
                for (var variante : ArteDaLogo.Variante.values()) {
                    var desenho = ArteDaLogo.montar(modelo, variante, NOMES.get(1), cor);
                    byte[] png = RenderizadorDeArte.png(desenho.arte(), desenho.semFundo(), null);
                    BufferedImage imagem = ImageIO.read(new ByteArrayInputStream(png));
                    assertThat(png.length).as("%s %s %s", modelo, variante, cor).isLessThanOrEqualTo(MarcaService.LOGO_MAXIMO_BYTES);
                    assertThat(Math.max(imagem.getWidth(), imagem.getHeight())).isLessThanOrEqualTo(MarcaService.LOGO_LADO_MAXIMO);
                    int canto = imagem.getRGB(0, 0) >>> 24;
                    assertThat(canto).as("%s %s", modelo, variante).isEqualTo(desenho.semFundo() ? 0 : 255);
                }
            }
        }
    }

    @Test
    void aConsultoriaSoAcompanhaONomeQueNaoADiz() {
        assertThat(textos("Aurora")).contains("CONSULTORIA");
        assertThat(textos("Consultoria Aurora")).containsExactly("Consultoria Aurora");
    }

    @Test
    void nomeVazioLongoDemaisOuComEmojiERecusado() {
        // O último caberia depois de limpo: o pedido bruto acima de 200 nem chega lá.
        for (String nome : List.of("  ", "a".repeat(ArteDaLogo.NOME_MAXIMO + 1), "Força 🔥", "W".repeat(ArteDaLogo.NOME_MAXIMO),
                "Aurora" + " ".repeat(200))) {
            assertThatThrownBy(() -> ArteDaLogo.montar(ArteDaLogo.Modelo.NEON, ArteDaLogo.Variante.CLARA, nome, "#0F766E"))
                    .isInstanceOf(PostException.class);
        }
    }

    private static List<String> textos(String nome) {
        return ArteDaLogo.previa(ArteDaLogo.Modelo.ELEGANTE, nome, "#0F766E").elementos().stream()
                .filter(Arte.Texto.class::isInstance).map(e -> ((Arte.Texto) e).texto()).toList();
    }
}
