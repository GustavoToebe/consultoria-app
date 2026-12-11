package br.com.treinos.api.novidades;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** "Ver amanhã": adiado só enquanto hoje for antes da data guardada (o dia seguinte ao do adiamento). */
class NovidadesServiceTest {

    private static final LocalDate DIA = LocalDate.of(2026, 12, 10);

    @Test
    void adiadoNoDiaEVoltaNoSeguinte() {
        LocalDate ate = DIA.plusDays(1);
        assertThat(NovidadesService.adiadoHoje(ate, DIA)).isTrue();
        assertThat(NovidadesService.adiadoHoje(ate, DIA.plusDays(1))).isFalse();
        assertThat(NovidadesService.adiadoHoje(ate, DIA.plusDays(5))).isFalse();
        assertThat(NovidadesService.adiadoHoje(null, DIA)).isFalse();
    }
}
