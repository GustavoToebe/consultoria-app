package br.com.treinos.api.pagamentos;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** As datas das cobranças, sem banco nem relógio: fim de mês, ano bissexto, dia 31 em mês curto e retomada. */
class CalendarioDeCobrancaTest {

    private static LocalDate d(String iso) {
        return LocalDate.parse(iso);
    }

    @Test
    void competenciaContaSempreDaAncoraSemEncadearDatas() {
        LocalDate ancora = d("2027-01-31");
        LocalDate fevereiro = CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, d("2027-01-31"), null);
        LocalDate marco = CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, fevereiro, null);
        assertThat(fevereiro).isEqualTo(d("2027-02-28"));
        // Encadeando, 28/02 + 1 mês daria 28/03; a conta correta volta ao dia 31.
        assertThat(marco).isEqualTo(d("2027-03-31"));
    }

    @Test
    void anoBissextoAceitaVinteENoveDeFevereiro() {
        assertThat(CalendarioDeCobranca.proximaCompetencia(d("2028-01-29"), PeriodoDoPlano.MENSAL, d("2028-01-29"), null))
                .isEqualTo(d("2028-02-29"));
        assertThat(CalendarioDeCobranca.proximaCompetencia(d("2027-01-29"), PeriodoDoPlano.MENSAL, d("2027-01-29"), null))
                .isEqualTo(d("2027-02-28"));
    }

    @Test
    void periodicidadeAndaEmPassosDeMesesDoPlano() {
        LocalDate ancora = d("2027-01-15");
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.TRIMESTRAL, ancora, null)).isEqualTo(d("2027-04-15"));
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.SEMESTRAL, ancora, null)).isEqualTo(d("2027-07-15"));
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.ANUAL, ancora, null)).isEqualTo(d("2028-01-15"));
    }

    @Test
    void semCobrancaAindaComecaNaAncoraEPulaOQueJaExiste() {
        LocalDate ancora = d("2027-01-10");
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, null, null)).isEqualTo(ancora);
        // A maior competência existente é a de abril: a próxima é maio.
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, d("2027-04-10"), null)).isEqualTo(d("2027-05-10"));
    }

    @Test
    void parcelaUnicaNaoTemProximaCompetencia() {
        assertThatThrownBy(() -> CalendarioDeCobranca.proximaCompetencia(d("2027-01-10"), PeriodoDoPlano.PARCELA_UNICA, null, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void vencimentoNoDiaCombinadoDoMesDaCompetenciaQuandoAindaNaoPassou() {
        assertThat(CalendarioDeCobranca.vencimento(d("2027-03-01"), 10, null)).isEqualTo(d("2027-03-10"));
        assertThat(CalendarioDeCobranca.vencimento(d("2027-03-10"), 10, null)).isEqualTo(d("2027-03-10"));
    }

    @Test
    void vencimentoPassaParaOMesSeguinteQuandoODiaJaPassouDaCompetencia() {
        assertThat(CalendarioDeCobranca.vencimento(d("2027-03-20"), 10, null)).isEqualTo(d("2027-04-10"));
    }

    @Test
    void dia31EmMesCurtoVaiParaOUltimoDia() {
        assertThat(CalendarioDeCobranca.vencimento(d("2027-04-01"), 31, null)).isEqualTo(d("2027-04-30"));
        assertThat(CalendarioDeCobranca.vencimento(d("2027-02-01"), 31, null)).isEqualTo(d("2027-02-28"));
        assertThat(CalendarioDeCobranca.vencimento(d("2028-02-01"), 31, null)).isEqualTo(d("2028-02-29"));
        assertThat(CalendarioDeCobranca.vencimento(d("2027-05-01"), 31, null)).isEqualTo(d("2027-05-31"));
    }

    @Test
    void dia31NaCompetenciaDoDia30DeAbrilFicaNoMesmoDia() {
        assertThat(CalendarioDeCobranca.vencimento(d("2027-04-30"), 31, null)).isEqualTo(d("2027-04-30"));
    }

    @Test
    void pisoImpedeVencimentoAnteriorAHoje() {
        // Piso em 20/03 com dia 10: a primeira data possível é 10/04, não 10/03.
        assertThat(CalendarioDeCobranca.vencimento(d("2027-03-01"), 10, d("2027-03-20"))).isEqualTo(d("2027-04-10"));
        // Piso anterior à competência não muda nada.
        assertThat(CalendarioDeCobranca.vencimento(d("2027-03-01"), 10, d("2027-02-01"))).isEqualTo(d("2027-03-10"));
    }

    @Test
    void retomadaSemNenhumaPagaVaiParaHoje() {
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.TRIMESTRAL, d("2027-11-01"), null)).isEqualTo(d("2027-11-01"));
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.MENSAL, d("2027-11-01"), null)).isEqualTo(d("2027-11-01"));
    }

    @Test
    void retomadaNaoSobrepoePeriodoPagoEPisoEODiaSeguinteAoFim() {
        // Trimestral pago de 01/10: o período vai até 31/12, o dia seguinte ao fim é 01/01; retomar em 01/11 fica em 01/01.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.TRIMESTRAL, d("2027-10-01"), d("2027-10-01")))
                .isEqualTo(d("2028-01-01"));
        // Semestral e anual, com a mesma conta de meses.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.SEMESTRAL, d("2027-10-01"), d("2027-10-01")))
                .isEqualTo(d("2028-04-01"));
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.ANUAL, d("2027-03-10"), d("2027-03-10")))
                .isEqualTo(d("2028-03-10"));
        // Mensal pago de 15/06 cobre até 14/07: retomar em 10/07 fica em 15/07.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-07-10"), PeriodoDoPlano.MENSAL, d("2027-06-15"), d("2027-06-15")))
                .isEqualTo(d("2027-07-15"));
    }

    @Test
    void retomadaDepoisDoFimDoPeriodoPagoValeHojeEOFimExatoTambem() {
        // Mensal pago de 15/06: o dia seguinte ao fim é 15/07; retomar em 20/07 vale hoje, em 15/07 também (igual).
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-07-20"), PeriodoDoPlano.MENSAL, d("2027-06-15"), d("2027-06-15")))
                .isEqualTo(d("2027-07-20"));
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-07-15"), PeriodoDoPlano.MENSAL, d("2027-06-15"), d("2027-06-15")))
                .isEqualTo(d("2027-07-15"));
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2028-04-02"), PeriodoDoPlano.TRIMESTRAL, d("2027-10-01"), d("2027-10-01")))
                .isEqualTo(d("2028-04-02"));
    }

    @Test
    void retomadaComPagoEmFimDeMesUsaAMesmaContaDeMesesDasCompetencias() {
        // Pago de 31/01 mensal: 31/01 + 1 mês = 28/02 (o último dia do mês, como nas competências); em 2028, 29/02.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-02-10"), PeriodoDoPlano.MENSAL, d("2027-01-31"), d("2027-01-31")))
                .isEqualTo(d("2027-02-28"));
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2028-02-10"), PeriodoDoPlano.MENSAL, d("2028-01-31"), d("2028-01-31")))
                .isEqualTo(d("2028-02-29"));
        // Já passou do fim: vale hoje.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-03-05"), PeriodoDoPlano.MENSAL, d("2027-01-31"), d("2027-01-31")))
                .isEqualTo(d("2027-03-05"));
        // Anual pago em 29/02/2028: o dia seguinte ao fim é 28/02/2029.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2028-06-01"), PeriodoDoPlano.ANUAL, d("2028-02-29"), d("2028-02-29")))
                .isEqualTo(d("2029-02-28"));
    }

    @Test
    void periodoDeMesCurtoVaiAteODiaAntesDaCompetenciaSeguinteDaGrade() {
        LocalDate ancora = d("2027-01-31");
        // 31/01 cobre até 27/02 (a seguinte da grade é 28/02); 28/02 cobre até 30/03 (a seguinte é 31/03): sem buraco em março.
        assertThat(CalendarioDeCobranca.fimDoPeriodo(ancora, 1, d("2027-01-31"))).isEqualTo(d("2027-02-28"));
        assertThat(CalendarioDeCobranca.fimDoPeriodo(ancora, 1, d("2027-02-28"))).isEqualTo(d("2027-03-31"));
        assertThat(CalendarioDeCobranca.fimDoPeriodo(ancora, 1, d("2027-04-30"))).isEqualTo(d("2027-05-31"));
        // Dia 30 e 29, e ano bissexto.
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2027-01-30"), 1, d("2027-02-28"))).isEqualTo(d("2027-03-30"));
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2028-01-29"), 1, d("2028-02-29"))).isEqualTo(d("2028-03-29"));
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2027-01-29"), 1, d("2027-02-28"))).isEqualTo(d("2027-03-29"));
        // Trimestral: 30/11 cobre até 28/02 (a seguinte da grade é 28/02).
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2026-11-30"), 3, d("2026-11-30"))).isEqualTo(d("2027-02-28"));
    }

    @Test
    void competenciaDeGradeAntigaSegueCompetenciaMaisPasso() {
        // Uma competência que não é da grade da âncora (antes de uma retomada) termina em competência + passo.
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2027-06-17"), 1, d("2027-02-10"))).isEqualTo(d("2027-03-10"));
        assertThat(CalendarioDeCobranca.fimDoPeriodo(d("2027-01-15"), 1, d("2027-02-10"))).isEqualTo(d("2027-03-10"));
    }

    @Test
    void retomadaComPagoEmFimDeMesDeixaOPeriodoContinuoNoDia31() {
        // Âncora 31/01, paga de 28/02 (grade): o período vai até 30/03, então retomar em 10/03 recomeça em 31/03, não em 28/03.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-03-10"), PeriodoDoPlano.MENSAL, d("2027-01-31"), d("2027-02-28")))
                .isEqualTo(d("2027-03-31"));
    }

    @Test
    void parcelaUnicaNaoTemPisoPeloPeriodoPago() {
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-11-01"), PeriodoDoPlano.PARCELA_UNICA, d("2027-10-01"), d("2027-10-01")))
                .isEqualTo(d("2027-11-01"));
    }

    @Test
    void proximaNuncaFicaAntesDoFimDoPeriodoDaUltimaCoberta() {
        // Grade antiga em 15 de cada mês, mas a última coberta é 10/02: a próxima não pode vir antes de 10/03.
        LocalDate ancora = d("2027-01-15");
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, d("2027-02-10"), d("2027-02-10")))
                .isEqualTo(d("2027-03-15"));
        // Mesma âncora, sem piso: 15/02 seria devolvida, sobrepondo o período de 10/02.
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, d("2027-02-10"), null))
                .isEqualTo(d("2027-02-15"));
        // A cancelada maior continua pesando em "maior", mas o piso vem da coberta anterior.
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.TRIMESTRAL, d("2027-04-15"), d("2027-01-15")))
                .isEqualTo(d("2027-07-15"));
    }

    @Test
    void retomadaNaoSobrepoeOPeriodoDeCobrancaAbertaTambem() {
        // O argumento é a maior coberta (paga, aberta ou contestada): mensal aberta de 10/02, retomar em 15/02 vai para 10/03.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-02-15"), PeriodoDoPlano.MENSAL, d("2027-02-10"), d("2027-02-10")))
                .isEqualTo(d("2027-03-10"));
    }

    @Test
    void estornadaNaoCobrePeriodoMasContestadaCobre() {
        // Trimestral paga em 01/10 e retomada em 01/11. Estornada: sem cobertura, a âncora é hoje e a 01/10 só pesa em "maior".
        LocalDate hoje = d("2027-11-01");
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(hoje, PeriodoDoPlano.TRIMESTRAL, hoje, null)).isEqualTo(hoje);
        assertThat(CalendarioDeCobranca.proximaCompetencia(hoje, PeriodoDoPlano.TRIMESTRAL, d("2027-10-01"), null))
                .isEqualTo(hoje);
        // Contestada: cobre até 31/12, então a âncora e a próxima competência são 01/01.
        LocalDate ancora = CalendarioDeCobranca.ancoraDaRetomada(hoje, PeriodoDoPlano.TRIMESTRAL, d("2027-10-01"), d("2027-10-01"));
        assertThat(ancora).isEqualTo(d("2028-01-01"));
        assertThat(CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.TRIMESTRAL, d("2027-10-01"), d("2027-10-01")))
                .isEqualTo(d("2028-01-01"));
    }

    @Test
    void cobrancaAnteriorAAncoraNaoELidaComAPeriodicidadeNova() {
        // Mensal pago em 01/01, trocado para anual (âncora 01/02): a paga cobre até a âncora, não até 2028.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-02-12"), PeriodoDoPlano.ANUAL, d("2027-02-01"), d("2027-01-01")))
                .isEqualTo(d("2027-02-12"));
        assertThat(CalendarioDeCobranca.proximaCompetencia(d("2027-02-12"), PeriodoDoPlano.ANUAL, d("2027-02-01"), d("2027-01-01")))
                .isEqualTo(d("2027-02-12"));
        // Anual pago em 01/01/2027, trocado para mensal (âncora 01/01/2028): o ano pago continua coberto.
        assertThat(CalendarioDeCobranca.ancoraDaRetomada(d("2027-03-10"), PeriodoDoPlano.MENSAL, d("2028-01-01"), d("2027-01-01")))
                .isEqualTo(d("2028-01-01"));
    }

    @Test
    void retomadaRecolocaAAncoraNoDiaDaRetomada() {
        // Depois de uma pausa a âncora é o dia da retomada: as competências seguem dele, não do início antigo.
        LocalDate ancora = d("2027-06-17");
        LocalDate competencia = CalendarioDeCobranca.proximaCompetencia(ancora, PeriodoDoPlano.MENSAL, d("2027-02-10"), null);
        assertThat(competencia).isEqualTo(ancora);
        assertThat(CalendarioDeCobranca.vencimento(competencia, 5, null)).isEqualTo(d("2027-07-05"));
    }

    @Test
    void depoisDoTesteEncerradoPulaSoOQueJaTinhaVencidoNaRetomada() {
        // Início no dia 25, vencimento no dia 22: a de 25/12 só vence em 22/01, então assinar em 03/01 ainda a cobra.
        LocalDate ancora = d("2027-10-25");
        assertThat(CalendarioDeCobranca.semOsMesesParados(ancora, PeriodoDoPlano.MENSAL, d("2027-12-25"), d("2027-11-25"),
                22, d("2028-01-03"))).isEqualTo(d("2027-12-25"));
        // Assinando só em março, ficam para trás as vencidas e sobra a primeira que ainda vence.
        assertThat(CalendarioDeCobranca.semOsMesesParados(ancora, PeriodoDoPlano.MENSAL, d("2027-12-25"), d("2027-11-25"),
                22, d("2028-03-03"))).isEqualTo(d("2028-02-25"));
    }
}
