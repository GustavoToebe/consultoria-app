package br.com.treinos.api.googleagenda;

import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Excecao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Serie;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** A regra de repetição e a ocorrência remarcada como vão ao Google. */
class EventosDoGoogleTest {

    private static final LocalDate DIA = LocalDate.of(2026, 12, 7);

    private static Serie serie(LocalTime hora, String recorrencia, LocalDate ate, Integer vezes) {
        return new Serie(DIA, hora, hora == null ? null : 60, "Sala", recorrencia, 0b0000101, ate, vezes, null);
    }

    private static String regra(String recorrencia) {
        return EventosDoGoogle.regra(serie(null, recorrencia, null, null), List.of()).getFirst();
    }

    @Test
    void cadaRepeticaoViraARegraDoGoogle() {
        assertThat(regra("DIARIA")).isEqualTo("RRULE:FREQ=DAILY");
        assertThat(regra("DIAS_UTEIS")).isEqualTo("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
        assertThat(regra("SEMANAL")).isEqualTo("RRULE:FREQ=WEEKLY;BYDAY=MO,WE");
        assertThat(regra("MENSAL")).isEqualTo("RRULE:FREQ=MONTHLY");
        assertThat(regra("ANUAL")).isEqualTo("RRULE:FREQ=YEARLY");
        assertThat(EventosDoGoogle.regra(serie(null, "NENHUMA", null, null), List.of())).isEmpty();
    }

    /** Com hora, o fim da série é o último instante do dia em Brasília, escrito em UTC. */
    @Test
    void oFimDaSerieRespeitaOFuso() {
        LocalDate ate = LocalDate.of(2026, 12, 31);
        assertThat(EventosDoGoogle.regra(serie(LocalTime.of(22, 0), "DIARIA", ate, null), List.of()))
                .containsExactly("RRULE:FREQ=DAILY;UNTIL=20270101T025959Z");
        assertThat(EventosDoGoogle.regra(serie(null, "DIARIA", ate, null),
                List.of(new Excecao(DIA.plusDays(1), true, null, null, null, null, null, null))))
                .containsExactly("RRULE:FREQ=DAILY;UNTIL=20261231", "EXDATE;VALUE=DATE:20261208");
    }

    /** Série com fim e sem nada a mostrar sai do Google: recorrência toda em EXDATE não vai. */
    @Test
    void serieComTodasAsOcorrenciasForaNaoVai() {
        LocalTime nove = LocalTime.of(9, 0);
        Excecao excluida = new Excecao(DIA, true, null, null, null, null, null, null);
        Excecao primeira = new Excecao(DIA, false, null, null, LocalTime.of(14, 0), null, null, null);
        Excecao segunda = new Excecao(DIA.plusDays(1), false, DIA.plusDays(3), null, null, null, null, null);

        assertThat(EventosDoGoogle.temOcorrencia(serie(nove, "DIARIA", DIA, null), List.of(excluida))).isFalse();
        assertThat(EventosDoGoogle.temOcorrencia(serie(nove, "DIARIA", null, 2), List.of(primeira, segunda))).isFalse();
        assertThat(EventosDoGoogle.temOcorrencia(serie(nove, "DIARIA", null, 2), List.of(primeira))).isTrue();
        assertThat(EventosDoGoogle.temOcorrencia(serie(nove, "DIARIA", null, null), List.of(excluida))).isTrue();
    }

    @Test
    void aOcorrenciaRemarcadaHerdaOQueNaoMudouEApagaOLocalVazio() {
        Serie s = serie(LocalTime.of(9, 0), "DIARIA", null, null);
        GoogleCliente.Evento movida = EventosDoGoogle.ocorrencia("a", s,
                new Excecao(DIA, false, DIA.plusDays(2), null, null, null, "", null));
        assertThat(movida.local()).isNull();
        assertThat(movida.inicio().toString()).isEqualTo("2026-12-09T12:00:00Z");
        assertThat(movida.fim().toString()).isEqualTo("2026-12-09T13:00:00Z");
        GoogleCliente.Evento diaTodo = EventosDoGoogle.ocorrencia("a", s,
                new Excecao(DIA, false, null, true, null, null, null, null));
        assertThat(diaTodo.inicio()).isEqualTo(DIA);
        assertThat(diaTodo.local()).isEqualTo("Sala");
    }
}
