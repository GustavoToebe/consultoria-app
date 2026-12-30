package br.com.treinos.api.fotos;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class DataParaAIdadeTest {

    @Test
    void fotoEnviadaNaVesperaDaDataAgendadaContaADoEnvio() {
        LocalDate agendada = LocalDate.of(2026, 3, 10);
        // 09/03 às 23h de Brasília.
        assertThat(ComparacaoDeFotosService.dataParaAIdade(agendada, Instant.parse("2026-03-10T02:00:00Z")))
                .isEqualTo(LocalDate.of(2026, 3, 9));
        assertThat(ComparacaoDeFotosService.dataParaAIdade(agendada, Instant.parse("2026-03-12T12:00:00Z"))).isEqualTo(agendada);
        assertThat(ComparacaoDeFotosService.dataParaAIdade(agendada, null)).isEqualTo(agendada);
    }
}
