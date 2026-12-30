package br.com.treinos.api.arte;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.fotos.JpegSemMetadados;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.font.FontRenderContext;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** Texto e desenho da arte. Os casos de texto de {@code paridade-arte/arte-casos.json} também rodam no app ({@code arte.test.ts}). */
class ArteTest {

    @TestFactory
    Stream<DynamicTest> textoIgualAoDaPrevia() throws Exception {
        JsonNode raiz;
        try (InputStream in = getClass().getResourceAsStream("/paridade-arte/arte-casos.json")) {
            raiz = JsonMapper.builder().build().readTree(in);
        }
        return raiz.path("textos").valueStream().map(caso -> DynamicTest.dynamicTest(caso.path("entrada").path("texto").asString(), () -> {
            JsonNode e = caso.path("entrada");
            JsonNode l = e.path("lugar");
            var r = TextoDaArte.ajustar(new Arte.Texto(new Retangulo(l.path("x").asInt(), l.path("y").asInt(), l.path("largura").asInt(),
                    l.path("altura").asInt()), e.path("texto").asString(), FonteDaArte.valueOf(e.path("fonte").asString()),
                    e.path("cor").asString(), e.path("maximo").asInt(), e.path("minimo").asInt(), e.path("linhas").asInt()));
            JsonNode esperado = caso.path("esperado");
            assertThat(r.tamanho()).isEqualTo(esperado.path("tamanho").asInt());
            assertThat(r.cortado()).isEqualTo(esperado.path("cortado").asBoolean());
            assertThat(r.linhas()).extracting(TextoDaArte.Linha::texto)
                    .isEqualTo(esperado.path("linhas").valueStream().map(n -> n.path("texto").asString()).toList());
            for (int i = 0; i < r.linhas().size(); i++) {
                assertThat(r.linhas().get(i).base()).isCloseTo(esperado.path("linhas").get(i).path("base").asDouble(), within(1e-6));
            }
        }));
    }

    @Test
    void todaFonteDaConsultoriaTemArquivoEATabelaDizALarguraReal() {
        List<FonteDaArte> usadas = new ArrayList<>(List.of(FonteDaArte.TEXTO, FonteDaArte.TEXTO_LEVE, FonteDaArte.SERIFADA));
        for (Consultoria.Fonte f : Consultoria.Fonte.values()) {
            usadas.add(FonteDaArte.valueOf(f.name()));
        }
        assertThat(usadas).containsExactlyInAnyOrder(FonteDaArte.values());
        FontRenderContext contexto = new FontRenderContext(null, true, true);
        for (FonteDaArte f : usadas) {
            assertThat(f.escreve("Evolução em três meses: já são 90!")).as(f.name()).isTrue();
            assertThat(f.escreve("Força \uD83D\uDCAA")).isFalse();
            for (char c : "AaçãMW09 é".toCharArray()) {
                double real = f.fonte().deriveFont(1000f).createGlyphVector(contexto, new char[] {c}).getGlyphMetrics(0).getAdvanceX();
                assertThat((double) f.largura(String.valueOf(c))).as(f + " " + c).isCloseTo(real, within(1.5));
            }
        }
    }

    /** O brilho do Neon sai no arquivo: perto da letra o fundo ganha a cor, longe não; o halo tinge o meio e some na borda. */
    @Test
    void desenhaOBrilhoEmVoltaDaLetraEOHaloNoFundo() throws Exception {
        var lugar = new Retangulo(0, 200, 1080, 300);
        var liso = new Arte.Texto(lugar, "IIII", FonteDaArte.TEXTO, "#FFFFFF", 200, 200, 1);
        var comBrilho = new Arte.Texto(lugar, "IIII", FonteDaArte.TEXTO, "#FFFFFF", 200, 200, 1, null, null,
                new Arte.Brilho("#00FFFF", 30, 10, 8));

        BufferedImage sem = desenhar(new Arte(1080, 1080, "#000000", List.of(liso)));
        BufferedImage com = desenhar(new Arte(1080, 1080, "#000000",
                List.of(new Arte.Halo(new Retangulo(0, 600, 1080, 400), "#FF0000", 60), comBrilho)));

        // O primeiro ponto da letra, da esquerda para a direita, numa linha que corta as quatro.
        int y = lugar.y() + 100;
        while (y < lugar.y() + lugar.altura() && primeiroClaro(sem, y) < 0) {
            y += 10;
        }
        int x = primeiroClaro(sem, y);
        assertThat(x).isPositive();
        assertThat(new Color(com.getRGB(x - 8, y)).getGreen()).isGreaterThan(40);
        assertThat(perto(sem, x - 8, y, Color.BLACK)).isTrue();
        assertThat(perto(com, x - 60, y, Color.BLACK)).isTrue();
        assertThat(new Color(com.getRGB(540, 800)).getRed()).isGreaterThan(120);
        assertThat(perto(com, 5, 610, Color.BLACK)).isTrue();
    }

    private static BufferedImage desenhar(Arte arte) throws Exception {
        return ImageIO.read(new ByteArrayInputStream(RenderizadorDeArte.jpeg(arte, List.of(), null)));
    }

    private static int primeiroClaro(BufferedImage img, int y) {
        for (int x = 0; x < img.getWidth(); x++) {
            Color c = new Color(img.getRGB(x, y));
            if (c.getRed() > 200 && c.getGreen() > 200 && c.getBlue() > 200) {
                return x;
            }
        }
        return -1;
    }

    @Test
    void desenhaFundoFormaFotoArredondadaTextoELogoSemMetadados() throws Exception {
        var foto = new Retangulo(100, 100, 400, 400);
        var arte = new Arte(1080, 1080, "#00FF00", List.of(
                new Arte.Forma(new Retangulo(0, 0, 1080, 20), "#0000FF", 0),
                new Arte.Foto(foto, 40, 0),
                new Arte.Texto(new Retangulo(100, 600, 800, 200), "Título de teste", FonteDaArte.METAL, "#FFFFFF", 120, 36, 1),
                new Arte.Logo(new Retangulo(400, 900, 300, 100))));
        BufferedImage logo = new BufferedImage(1000, 1000, BufferedImage.TYPE_INT_ARGB);
        logo.createGraphics().fillRect(0, 0, 1000, 1000);

        byte[] jpeg = RenderizadorDeArte.jpeg(arte, List.of(FotoDaArte.preparar(
                FotosDeTeste.jpegDeQuadrantes(600, 600), arte.lugaresDasFotos(), null)), logo);

        assertThat(JpegSemMetadados.temMetadados(jpeg)).isFalse();
        BufferedImage saida = ImageIO.read(new ByteArrayInputStream(jpeg));
        assertThat(saida.getWidth()).isEqualTo(1080);
        assertThat(saida.getHeight()).isEqualTo(1080);
        assertThat(perto(saida, 500, 8, Color.BLUE)).isTrue();
        assertThat(perto(saida, 200, 200, Color.RED)).isTrue();
        // O canto da foto é o fundo (arredondado); no meio do lado já é a foto.
        assertThat(perto(saida, 102, 102, Color.GREEN)).isTrue();
        assertThat(perto(saida, 200, 104, Color.RED)).isTrue();
        // A logo quadrada entra inteira, no meio do lugar.
        assertThat(perto(saida, 550, 950, Color.WHITE)).isTrue();
        assertThat(perto(saida, 410, 950, Color.GREEN)).isTrue();
        int branco = 0;
        for (int x = 100; x < 900; x++) {
            branco += perto(saida, x, 700, Color.WHITE) ? 1 : 0;
        }
        assertThat(branco).isBetween(50, 600);
    }

    private static boolean perto(BufferedImage i, int x, int y, Color c) {
        Color p = new Color(i.getRGB(x, y));
        return Math.abs(p.getRed() - c.getRed()) < 40 && Math.abs(p.getGreen() - c.getGreen()) < 40 && Math.abs(p.getBlue() - c.getBlue()) < 40;
    }
}
