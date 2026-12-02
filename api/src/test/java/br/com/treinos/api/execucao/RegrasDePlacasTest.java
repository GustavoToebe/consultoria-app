package br.com.treinos.api.execucao;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/** Os mesmos casos de {@code app/src/dominio/cargaEmPlacas.test.ts}. */
class RegrasDePlacasTest {

    @Test
    void pesoDaPlacaDe0_5a50ComAte2Casas() {
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("0.5"))).isTrue();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("50"))).isTrue();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("2.25"))).isTrue();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("7.500"))).as("zeros à direita não contam").isTrue();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("0.000"))).isFalse();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("0.4"))).isFalse();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("50.5"))).isFalse();
        assertThat(RegrasDePlacas.pesoValido(new BigDecimal("2.255"))).isFalse();
        assertThat(RegrasDePlacas.pesoValido(null)).isFalse();
    }

    @Test
    void placasInteirasDe1a50ComACargaDentroDe2000() {
        assertThat(RegrasDePlacas.placasValidas(1, new BigDecimal("5"))).isTrue();
        assertThat(RegrasDePlacas.placasValidas(50, new BigDecimal("5"))).isTrue();
        assertThat(RegrasDePlacas.placasValidas(0, new BigDecimal("5"))).isFalse();
        assertThat(RegrasDePlacas.placasValidas(51, new BigDecimal("5"))).isFalse();
        assertThat(RegrasDePlacas.placasValidas(null, new BigDecimal("5"))).isFalse();
        assertThat(RegrasDePlacas.placasValidas(40, new BigDecimal("50"))).isTrue();
        assertThat(RegrasDePlacas.placasValidas(41, new BigDecimal("50"))).isFalse();
    }

    @Test
    void cargaEPlacasVezesPeso() {
        assertThat(RegrasDePlacas.carga(6, new BigDecimal("5"))).isEqualByComparingTo("30");
        assertThat(RegrasDePlacas.carga(3, new BigDecimal("7.25"))).isEqualByComparingTo("21.75");
        assertThat(RegrasDePlacas.cargaConfere(new BigDecimal("30.00"), 6, new BigDecimal("5"))).isTrue();
        assertThat(RegrasDePlacas.cargaConfere(new BigDecimal("31"), 6, new BigDecimal("5"))).isFalse();
        assertThat(RegrasDePlacas.cargaConfere(null, 6, new BigDecimal("5"))).isFalse();
    }
}
