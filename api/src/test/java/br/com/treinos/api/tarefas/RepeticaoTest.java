package br.com.treinos.api.tarefas;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

import static java.time.DayOfWeek.FRIDAY;
import static java.time.DayOfWeek.MONDAY;
import static org.assertj.core.api.Assertions.assertThat;

/** A próxima de uma tarefa que se repete: uma só, sempre depois de hoje (sem fila de atrasadas). */
class RepeticaoTest {

    private static LocalDate dia(String iso) {
        return LocalDate.parse(iso);
    }

    @Test
    void todoDiaVaiParaOSeguinteEAtrasadaPulaParaAmanha() {
        assertThat(Repeticao.DIARIA.proxima(dia("2027-01-10"), Set.of(), dia("2027-01-10"))).isEqualTo(dia("2027-01-11"));
        assertThat(Repeticao.DIARIA.proxima(dia("2027-01-01"), Set.of(), dia("2027-01-10"))).isEqualTo(dia("2027-01-11"));
        // Concluída antes da hora: a próxima segue a data da tarefa, não hoje.
        assertThat(Repeticao.DIARIA.proxima(dia("2027-01-20"), Set.of(), dia("2027-01-10"))).isEqualTo(dia("2027-01-21"));
    }

    @Test
    void oDiaViraEmBrasiliaENaoEmUtc() {
        Tarefa tarefa = new Tarefa(UUID.randomUUID(), UUID.randomUUID());
        tarefa.escrever("Todo dia", null, dia("2027-01-01"), null, Repeticao.DIARIA, Set.of());

        // 23:30 de 01/01 em Brasília (já é 02/01 em UTC): a próxima ainda é 02/01.
        assertThat(tarefa.seguinte(Instant.parse("2027-01-02T02:30:00Z")).getData()).isEqualTo(dia("2027-01-02"));
        // 00:30 de 02/01 em Brasília: 02/01 é hoje, a próxima é 03/01.
        assertThat(tarefa.seguinte(Instant.parse("2027-01-02T03:30:00Z")).getData()).isEqualTo(dia("2027-01-03"));
    }

    @Test
    void diasDaSemanaAchaOProximoEscolhido() {
        // 01/01/2027 é sexta.
        assertThat(Repeticao.SEMANAL.proxima(dia("2027-01-01"), Set.of(MONDAY, FRIDAY), dia("2027-01-01"))).isEqualTo(dia("2027-01-04"));
        assertThat(Repeticao.SEMANAL.proxima(dia("2027-01-04"), Set.of(MONDAY, FRIDAY), dia("2027-01-04"))).isEqualTo(dia("2027-01-08"));
        assertThat(Repeticao.SEMANAL.proxima(dia("2026-12-04"), Set.of(FRIDAY), dia("2027-01-01"))).isEqualTo(dia("2027-01-08"));
    }

    @Test
    void todoMesPulaOMesSemODiaEGuardaODiaOriginal() {
        assertThat(Repeticao.MENSAL.proxima(dia("2027-01-31"), Set.of(), dia("2027-01-31"))).isEqualTo(dia("2027-03-31"));
        assertThat(Repeticao.MENSAL.proxima(dia("2026-11-15"), Set.of(), dia("2027-01-15"))).isEqualTo(dia("2027-02-15"));
    }
}
