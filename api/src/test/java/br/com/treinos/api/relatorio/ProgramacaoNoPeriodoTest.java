package br.com.treinos.api.relatorio;

import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.MudancaDeAcesso;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.Pausa;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.Trecho;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.Vigencia;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class ProgramacaoNoPeriodoTest {

    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();

    private static LocalDate d(int dia) {
        return LocalDate.of(2026, 11, dia);
    }

    @Test
    void planoTrocadoNoMesValeDaPublicacaoEmDiante() {
        assertThat(ProgramacaoNoPeriodo.trechos(List.of(new Vigencia(A, d(1), null, 1, false), new Vigencia(B, d(16), null, 2, false)), d(9), d(22)))
                .containsExactly(new Trecho(d(9), d(15), A), new Trecho(d(16), d(22), B));
    }

    @Test
    void antesDaPublicacaoEDepoisDoFimNaoHaPrescricaoENemOAnteriorVolta() {
        var vigencias = List.of(new Vigencia(A, d(3), null, 1, false), new Vigencia(B, d(10), d(12), 2, false));
        assertThat(ProgramacaoNoPeriodo.trechos(vigencias, d(1), d(20)))
                .containsExactly(new Trecho(d(3), d(9), A), new Trecho(d(10), d(12), B));
        assertThat(ProgramacaoNoPeriodo.trechos(List.of(), d(1), d(20))).isEmpty();
    }

    @Test
    void planoExcluidoSemDataEncerraOAnteriorMasNaoDaBase() {
        assertThat(ProgramacaoNoPeriodo.trechos(List.of(new Vigencia(A, d(1), null, 1, false), new Vigencia(B, d(5), null, 2, true)), d(1), d(8)))
                .containsExactly(new Trecho(d(1), d(4), A), new Trecho(d(5), d(8), null));
    }

    @Test
    void versaoAgendadaContaDaLiberacaoEATrocadaAntesDelaNaoConta() {
        Instant p1 = Instant.parse("2026-11-01T12:00:00Z");
        Instant p2 = Instant.parse("2026-11-05T12:00:00Z");
        Instant depois = Instant.parse("2026-11-10T03:05:00Z");
        List<Instant> agendadas = List.of(p1.plusMillis(9), p2.plusMillis(9));
        assertThat(ProgramacaoNoPeriodo.visivelDesde(p1, p2, agendadas, List.of(depois))).isNull();
        assertThat(ProgramacaoNoPeriodo.visivelDesde(p2, null, agendadas, List.of(depois))).isEqualTo(depois);
        // Publicada na hora: não tem evento de agendamento nem de liberação.
        assertThat(ProgramacaoNoPeriodo.visivelDesde(p1, p2, List.of(), List.of(depois))).isEqualTo(p1);
    }

    @Test
    void pausasAbertasFechadasESemComecoConhecido() {
        assertThat(ProgramacaoNoPeriodo.pausas(List.of(new MudancaDeAcesso(d(5), true), new MudancaDeAcesso(d(9), false)), null, d(1)))
                .containsExactly(new Pausa(d(5), d(8)));
        assertThat(ProgramacaoNoPeriodo.pausas(List.of(new MudancaDeAcesso(d(9), false), new MudancaDeAcesso(d(20), true)), d(20), d(1)))
                .containsExactly(new Pausa(d(1), d(8)), new Pausa(d(20), null));
        // Pausou e voltou no mesmo dia: não perdeu dia nenhum.
        assertThat(ProgramacaoNoPeriodo.pausas(List.of(new MudancaDeAcesso(d(5), true), new MudancaDeAcesso(d(5), false)), null, d(1))).isEmpty();
        assertThat(ProgramacaoNoPeriodo.pausas(List.of(), d(7), d(1))).containsExactly(new Pausa(d(7), null));
    }
}
