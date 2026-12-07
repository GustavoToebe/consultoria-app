package br.com.treinos.api.pastas;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** A virada do dia da trava da pasta concluída: o dia é o de Brasília, nunca o do instante em UTC. */
class TravaDaPastaConcluidaTest {

    @Test
    void conclusaoDeMadrugadaEmUtcAindaEODiaAnteriorEmBrasilia() {
        assertThat(TravaDaPastaConcluida.diaDaConclusao(Instant.parse("2026-12-01T01:30:00Z")))
                .isEqualTo(LocalDate.parse("2026-11-30"));
        assertThat(TravaDaPastaConcluida.diaDaConclusao(Instant.parse("2026-12-01T03:00:00Z")))
                .isEqualTo(LocalDate.parse("2026-12-01"));
    }

    @Test
    void recusaSoDepoisDoDiaDaConclusao() {
        UUID pasta = UUID.randomUUID();
        Map<UUID, LocalDate> travadas = Map.of(pasta, LocalDate.parse("2026-11-30"));
        assertThat(TravaDaPastaConcluida.recusa(travadas, pasta, LocalDate.parse("2026-11-29"))).isFalse();
        assertThat(TravaDaPastaConcluida.recusa(travadas, pasta, LocalDate.parse("2026-11-30"))).isFalse();
        assertThat(TravaDaPastaConcluida.recusa(travadas, pasta, LocalDate.parse("2026-12-01"))).isTrue();
        assertThat(TravaDaPastaConcluida.recusa(travadas, null, LocalDate.parse("2026-12-01"))).isFalse();
        assertThat(TravaDaPastaConcluida.recusa(travadas, UUID.randomUUID(), LocalDate.parse("2026-12-01"))).isFalse();
    }
}
