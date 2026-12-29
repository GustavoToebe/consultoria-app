package br.com.treinos.api.googleagenda;

import br.com.treinos.api.agenda.TipoDeRecorrencia;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Excecao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Serie;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** O retrato que evita o eco e o que o app sabe representar, com fuso e regra vindos do Google. */
class RetratoDoGoogleTest {

    private static final LocalDate SEGUNDA = LocalDate.of(2027, 3, 1);

    private static GoogleCliente.Lido lido(String inicio, String fuso, List<String> recorrencia) {
        return new GoogleCliente.Lido("id", false, null, "Título", null, Instant.parse(inicio),
                Instant.parse(inicio).plusSeconds(3600), fuso, recorrencia, null, null);
    }

    @Test
    void oQueOAppMandaVoltaComOMesmoRetratoEmCadaRepeticao() {
        for (String tipo : List.of("NENHUMA", "DIARIA", "SEMANAL", "DIAS_UTEIS", "MENSAL", "ANUAL")) {
            Serie serie = new Serie(SEGUNDA, LocalTime.of(21, 30), 60, "Sala", tipo, 0b0000101,
                    "NENHUMA".equals(tipo) ? null : SEGUNDA.plusYears(2), null, "Título");
            var enviado = EventosDoGoogle.serie("id", serie,
                    List.of(new Excecao(SEGUNDA.plusYears(1), true, null, null, null, null, null, null)));
            var voltou = new GoogleCliente.Lido("id", false, null, enviado.titulo(), enviado.local(), enviado.inicio(),
                    enviado.fim(), "America/Sao_Paulo", enviado.recorrencia(), null, null);

            assertThat(RetratoDoGoogle.de(voltou)).as(tipo).isEqualTo(RetratoDoGoogle.de(enviado));
            assertThat(RetratoDoGoogle.representavel(voltou)).as(tipo).hasValueSatisfying(q -> {
                assertThat(q.tipo()).isEqualTo(TipoDeRecorrencia.valueOf(tipo));
                assertThat(q.data()).isEqualTo(SEGUNDA);
                assertThat(q.hora()).isEqualTo(LocalTime.of(21, 30));
            });
        }
    }

    @Test
    void outroFusoViraOHorarioDeBrasiliaESerieSoSeCairNosMesmosDias() {
        // 10h em Lisboa = 7h aqui; avulso entra, a série em fuso com horário de verão não.
        assertThat(RetratoDoGoogle.representavel(lido("2027-03-01T10:00:00Z", "Europe/Lisbon", List.of())))
                .hasValueSatisfying(q -> assertThat(q.hora()).isEqualTo(LocalTime.of(7, 0)));
        assertThat(RetratoDoGoogle.representavel(lido("2027-03-01T10:00:00Z", "Europe/Lisbon",
                List.of("RRULE:FREQ=DAILY")))).isEmpty();
        // Manaus (sem horário de verão), no mesmo dia: a série entra.
        assertThat(RetratoDoGoogle.representavel(lido("2027-03-01T13:00:00Z", "America/Manaus",
                List.of("RRULE:FREQ=DAILY")))).isPresent();
        // UNTIL em UTC antes do horário do evento vale o dia anterior.
        assertThat(RetratoDoGoogle.representavel(lido("2027-03-01T13:00:00Z", "America/Sao_Paulo",
                List.of("RRULE:FREQ=DAILY;UNTIL=20270309T120000Z")))).hasValueSatisfying(
                        q -> assertThat(q.ate()).isEqualTo(LocalDate.of(2027, 3, 8)));
    }
}
