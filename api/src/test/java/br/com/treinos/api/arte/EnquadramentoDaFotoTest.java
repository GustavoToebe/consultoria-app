package br.com.treinos.api.arte;

import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.InputStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/**
 * Paridade do enquadramento: os casos moram em {@code paridade-enquadramento/enquadramento-casos.json} (calculados à parte,
 * em frações exatas) e o app repete os mesmos no jest.
 */
class EnquadramentoDaFotoTest {

    @TestFactory
    Stream<DynamicTest> casosDeParidade() throws Exception {
        JsonNode raiz;
        try (InputStream in = getClass().getResourceAsStream("/paridade-enquadramento/enquadramento-casos.json")) {
            raiz = JsonMapper.builder().build().readTree(in);
        }
        double tolerancia = raiz.path("tolerancia").asDouble();
        assertThat(raiz.path("casos").size()).isGreaterThanOrEqualTo(20);
        return raiz.path("casos").valueStream().map(caso -> DynamicTest.dynamicTest(caso.path("nome").asString(),
                () -> conferir(caso, tolerancia)));
    }

    private static void conferir(JsonNode caso, double tolerancia) {
        int w = caso.path("foto").path("largura").asInt();
        int h = caso.path("foto").path("altura").asInt();
        int qw = caso.path("quadro").path("largura").asInt();
        int qh = caso.path("quadro").path("altura").asInt();
        JsonNode a = caso.path("ajuste");
        double zoom = a.path("zoom").asDouble();
        double cx = a.path("centroX").asDouble();
        double cy = a.path("centroY").asDouble();
        double rot = a.path("rotacao").asDouble();
        // O limite de baixo depende da foto e quem prende nele é o app; aqui confere-se o mínimo calculado.
        boolean zoomNaFaixa = EnquadramentoDaFoto.zoomPossivel(zoom)
                && zoom >= EnquadramentoDaFoto.calcular(w, h, qw, qh, 1, 0.5, 0.5, (int) rot).zoomMinimo() - tolerancia;
        boolean valido = EnquadramentoDaFoto.rotacaoValida(rot) && EnquadramentoDaFoto.centroValido(cx)
                && EnquadramentoDaFoto.centroValido(cy) && zoomNaFaixa;
        if (caso.has("erro")) {
            String campo = caso.path("erro").asString();
            assertThat(valido).isFalse();
            switch (campo) {
                case "zoom" -> assertThat(zoomNaFaixa).isFalse();
                case "rotacao" -> assertThat(EnquadramentoDaFoto.rotacaoValida(rot)).isFalse();
                case "centroX" -> assertThat(EnquadramentoDaFoto.centroValido(cx)).isFalse();
                case "centroY" -> assertThat(EnquadramentoDaFoto.centroValido(cy)).isFalse();
                default -> throw new AssertionError("campo desconhecido: " + campo);
            }
            return;
        }
        assertThat(valido).isTrue();
        var r = EnquadramentoDaFoto.calcular(w, h, qw, qh, zoom, cx, cy, (int) rot);
        JsonNode e = caso.path("esperado");
        assertThat(r.larguraGirada()).isCloseTo(e.path("fotoGirada").path("largura").asDouble(), within(tolerancia));
        assertThat(r.alturaGirada()).isCloseTo(e.path("fotoGirada").path("altura").asDouble(), within(tolerancia));
        assertThat(r.escalaCobrir()).isCloseTo(e.path("escalaCobrir").asDouble(), within(tolerancia));
        assertThat(r.escalaInteira()).isCloseTo(e.path("escalaInteira").asDouble(), within(tolerancia));
        assertThat(r.zoomMinimo()).isCloseTo(e.path("zoomMinimo").asDouble(), within(tolerancia));
        assertThat(r.escala()).isCloseTo(e.path("escala").asDouble(), within(tolerancia));
        JsonNode j = e.path("janela");
        assertThat(r.x()).isCloseTo(j.path("x").asDouble(), within(tolerancia));
        assertThat(r.y()).isCloseTo(j.path("y").asDouble(), within(tolerancia));
        assertThat(r.largura()).isCloseTo(j.path("largura").asDouble(), within(tolerancia));
        assertThat(r.altura()).isCloseTo(j.path("altura").asDouble(), within(tolerancia));
    }
}
