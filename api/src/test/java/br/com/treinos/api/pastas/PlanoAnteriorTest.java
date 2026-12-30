package br.com.treinos.api.pastas;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** A virada do dia do "feito no plano anterior": o dia é o de Brasília, nunca o do instante em UTC. */
class PlanoAnteriorTest {

    @Test
    void conclusaoDeMadrugadaEmUtcAindaEODiaAnteriorEmBrasilia() {
        assertThat(PlanoAnterior.diaDaConclusao(Instant.parse("2026-12-01T01:30:00Z")))
                .isEqualTo(LocalDate.parse("2026-11-30"));
        assertThat(PlanoAnterior.diaDaConclusao(Instant.parse("2026-12-01T03:00:00Z")))
                .isEqualTo(LocalDate.parse("2026-12-01"));
    }

    @Test
    void marcaSoDepoisDoDiaDaConclusao() {
        UUID pasta = UUID.randomUUID();
        Map<UUID, LocalDate> limites = Map.of(pasta, LocalDate.parse("2026-11-30"));
        assertThat(PlanoAnterior.marca(limites, pasta, LocalDate.parse("2026-11-29"))).isFalse();
        assertThat(PlanoAnterior.marca(limites, pasta, LocalDate.parse("2026-11-30"))).isFalse();
        assertThat(PlanoAnterior.marca(limites, pasta, LocalDate.parse("2026-12-01"))).isTrue();
        assertThat(PlanoAnterior.marca(limites, null, LocalDate.parse("2026-12-01"))).isFalse();
        assertThat(PlanoAnterior.marca(limites, UUID.randomUUID(), LocalDate.parse("2026-12-01"))).isFalse();
    }
}
