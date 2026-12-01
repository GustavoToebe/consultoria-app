package br.com.treinos.api.pagamentos;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class RegraDaPausaAutomaticaTest {

    private static final LocalDate VENCIMENTO = LocalDate.parse("2027-03-10");

    @Test
    void avisoDesdeTresDiasAntesEPausaEfetivaNuncaAntesDeTresDiasDoAviso() {
        LocalDate pausaEm = RegraDaPausaAutomatica.pausaEm(VENCIMENTO, 10);
        assertThat(pausaEm).isEqualTo(LocalDate.parse("2027-03-20"));
        assertThat(RegraDaPausaAutomatica.avisoDevido(LocalDate.parse("2027-03-16"), pausaEm)).isFalse();
        assertThat(RegraDaPausaAutomatica.avisoDevido(LocalDate.parse("2027-03-17"), pausaEm)).isTrue();
        assertThat(RegraDaPausaAutomatica.avisoDevido(LocalDate.parse("2027-03-25"), pausaEm)).isTrue(); // ligada tarde

        // Caso normal: aviso em pausaEm - 3, pausa em pausaEm.
        LocalDate avisoNormal = LocalDate.parse("2027-03-17");
        assertThat(RegraDaPausaAutomatica.pausaEfetiva(pausaEm, avisoNormal)).isEqualTo(pausaEm);
        assertThat(RegraDaPausaAutomatica.pausaDevida(LocalDate.parse("2027-03-19"), pausaEm, avisoNormal)).isFalse();
        assertThat(RegraDaPausaAutomatica.pausaDevida(pausaEm, pausaEm, avisoNormal)).isTrue();

        // Aviso tardio: a pausa espera 3 dias depois dele; aviso de hoje nunca pausa hoje.
        LocalDate avisoTarde = LocalDate.parse("2027-03-25");
        assertThat(RegraDaPausaAutomatica.pausaEfetiva(pausaEm, avisoTarde)).isEqualTo(LocalDate.parse("2027-03-28"));
        assertThat(RegraDaPausaAutomatica.pausaDevida(avisoTarde, pausaEm, avisoTarde)).isFalse();
        assertThat(RegraDaPausaAutomatica.pausaDevida(LocalDate.parse("2027-03-27"), pausaEm, avisoTarde)).isFalse();
        assertThat(RegraDaPausaAutomatica.pausaDevida(LocalDate.parse("2027-03-28"), pausaEm, avisoTarde)).isTrue();
        assertThat(RegraDaPausaAutomatica.diasRestantes(LocalDate.parse("2027-03-17"), pausaEm)).isEqualTo(3);
    }

    @Test
    void avisoVenceQuandoOPrazoMudouDepoisDeleOuAPausaFicouParada() {
        LocalDate pausaEm = LocalDate.parse("2027-03-20");
        LocalDate hoje = LocalDate.parse("2027-03-18");
        // O prazo mudou depois do aviso: em pausaEm - 3 vale, um dia antes não.
        assertThat(RegraDaPausaAutomatica.avisoVale(hoje, pausaEm, LocalDate.parse("2027-03-17"))).isTrue();
        assertThat(RegraDaPausaAutomatica.avisoVale(hoje, pausaEm, LocalDate.parse("2027-03-16"))).isFalse();
        // A pausa parada: até pausaEfetiva + 1 vale, depois não (também no aviso tardio, que conta da efetiva dele).
        assertThat(RegraDaPausaAutomatica.avisoVale(LocalDate.parse("2027-03-21"), pausaEm, LocalDate.parse("2027-03-17"))).isTrue();
        assertThat(RegraDaPausaAutomatica.avisoVale(LocalDate.parse("2027-03-22"), pausaEm, LocalDate.parse("2027-03-17"))).isFalse();
        LocalDate avisoTarde = LocalDate.parse("2027-03-25");
        assertThat(RegraDaPausaAutomatica.avisoVale(LocalDate.parse("2027-03-29"), pausaEm, avisoTarde)).isTrue();
        assertThat(RegraDaPausaAutomatica.avisoVale(LocalDate.parse("2027-03-30"), pausaEm, avisoTarde)).isFalse();
    }

    @Test
    void avisoDoMeuPlanoIgnoraOAvisoVencidoESomeQuandoACobrancaJaPausou() {
        var opcoes = new RegraDaPausaAutomatica.Opcoes(false, 3, true, 10);
        CobrancaAluno vencida = CobrancaAluno.avulsa(null, UUID.randomUUID(), 1, "Fictícia", 10_000, VENCIMENTO);
        LocalDate hoje = LocalDate.parse("2027-04-10"); // pausaEm 20/03, aviso de 17/03 vencido há dias
        var aviso = RegraDaPausaAutomatica.avisoDePausa(opcoes, false, true, vencida, LocalDate.parse("2027-03-17"), false, hoje);
        assertThat(aviso.pausaEm()).isEqualTo(hoje.plusDays(3));
        assertThat(aviso.diasRestantes()).isEqualTo(3);
        assertThat(RegraDaPausaAutomatica.avisoDePausa(opcoes, false, true, vencida, LocalDate.parse("2027-03-17"), true, hoje)).isNull();
        // O aviso que vale continua contando dele.
        assertThat(RegraDaPausaAutomatica.avisoDePausa(opcoes, false, true, vencida, LocalDate.parse("2027-03-17"), false,
                LocalDate.parse("2027-03-18")).pausaEm()).isEqualTo(LocalDate.parse("2027-03-20"));
    }

    @Test
    void textoDoAvisoSemTokenComValorEmReais() {
        var m = AvisoPrevioDaPausa.texto("Maria Fictícia Silva", "Consultoria\nFictícia", 1, 123_456, true, "https://app.teste");
        assertThat(m.texto()).contains("Olá, Maria.")
                .contains("Seu acesso será pausado em 1 dia se a mensalidade de R$ 1.234,56 não for paga.")
                .contains("https://app.teste/aluno/conta").doesNotContain("Silva");
        assertThat(m.assunto()).isEqualTo("Aviso de pausa do acesso - Consultoria Fictícia");
        assertThat(AvisoPrevioDaPausa.texto(null, null, 3, 100, false, "").texto())
                .contains("pausado em 3 dias se a cobrança de R$ 1,00").doesNotContain("/aluno/conta");
    }
}
