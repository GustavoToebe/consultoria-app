package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.conta.PlanoDaConsultoria;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.AdditionalAnswers.returnsFirstArg;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** O ciclo dos créditos é o mês civil de Brasília: vira à 00:00 do dia 1 (03:00 UTC), não à meia-noite UTC. */
class CreditosDoAgenteTest {

    private static CreditosDoAgente em(String instanteUtc, AgenteSaldo saldo, long franquia) {
        return em(instanteUtc, saldo, franquia, mock(PlanoDaConsultoria.class)); // sem plano aplicado
    }

    private static CreditosDoAgente em(String instanteUtc, AgenteSaldo saldo, long franquia, PlanoDaConsultoria plano) {
        var repo = mock(AgenteSaldoRepository.class);
        when(repo.daConsultoriaTravada()).thenReturn(Optional.of(saldo));
        when(repo.daConsultoria()).thenReturn(Optional.of(saldo));
        var propriedades = new AgenteProperties();
        propriedades.setFranquiaMensalPadrao(franquia);
        var leituras = mock(AgenteReservaDeLeituraRepository.class);
        when(leituras.save(any())).then(returnsFirstArg()); // sem id: a reserva não é acompanhada aqui
        return new CreditosDoAgente(repo, leituras, propriedades, plano,
                Clock.fixed(Instant.parse(instanteUtc), ZoneOffset.UTC));
    }

    private static DireitosLocais direitos(String codigo, String situacao) {
        return new DireitosLocais(UUID.randomUUID(), null, 0, situacao, true, null, null, codigo, codigo, Map.of(), List.of(),
                Instant.parse("2026-12-01T12:00:00Z"));
    }

    @ParameterizedTest
    @CsvSource({
            "TESTE, TRIAL, 500", "TESTE, BLOQUEADA, 500",
            "STARTER, ATIVA, 1500", "STARTER, INADIMPLENTE, 1500", "STARTER, TRIAL, 500",
            "PREMIUM, ATIVA, 3000", "PRO, ATIVA, 3000", "PRO, TRIAL, 500",
            "SARAIVA_TEAM, ATIVA, 3000", "SARAIVA_TEAM, TRIAL, 3000",
            "PROFISSIONAL, ATIVA, 7", "GRATUITO, TRIAL, 7"})
    void aFranquiaVemDoPlanoEPlanoDesconhecidoValeAConfiguracao(String codigo, String situacao, long franquia) {
        var plano = mock(PlanoDaConsultoria.class);
        when(plano.direitosAplicados()).thenReturn(Optional.of(direitos(codigo, situacao)));

        assertThat(em("2026-12-15T15:00:00Z", dezembroTodoUsado(), 7, plano).saldo().franquiaMensal()).isEqualTo(franquia);
    }

    @Test
    void semPlanoAplicadoValeAConfiguracao() {
        assertThat(em("2026-12-15T15:00:00Z", dezembroTodoUsado(), 7).saldo().franquiaMensal()).isEqualTo(7);
    }

    @Test
    void oUsadoNoMesContinuaValendoQuandoOPlanoMuda() {
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        saldo.usarDoMes(600, Instant.parse("2026-12-10T12:00:00Z"));
        var plano = mock(PlanoDaConsultoria.class);
        var creditos = em("2026-12-15T15:00:00Z", saldo, 0, plano);

        when(plano.direitosAplicados()).thenReturn(Optional.of(direitos("PRO", "ATIVA")));
        assertThat(creditos.saldo().disponivelMensal()).isEqualTo(2400);

        when(plano.direitosAplicados()).thenReturn(Optional.of(direitos("STARTER", "ATIVA")));
        assertThat(creditos.saldo().disponivelMensal()).isEqualTo(900);

        when(plano.direitosAplicados()).thenReturn(Optional.of(direitos("TESTE", "TRIAL")));
        assertThat(creditos.saldo().disponivelMensal()).isZero();
        assertThatThrownBy(creditos::reservar).isInstanceOf(ConflictException.class);
        assertThat(saldo.getUsadosNoCiclo()).isEqualTo(600);
    }

    private static AgenteSaldo dezembroTodoUsado() {
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        saldo.usarDoMes(5, Instant.parse("2026-12-10T12:00:00Z"));
        return saldo;
    }

    @Test
    void naUltimaHoraDeDezembroEmBrasiliaOCicloAindaEODeDezembro() {
        // 2027-01-01T02:30Z = 31/12 23:30 em Brasília (a franquia de 5 está toda usada).
        var saldo = dezembroTodoUsado();
        var creditos = em("2027-01-01T02:30:00Z", saldo, 5);

        assertThatThrownBy(creditos::reservar).isInstanceOf(ConflictException.class);
        assertThat(saldo.getCicloInicio()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(creditos.saldo().renovaEm()).isEqualTo(LocalDate.of(2027, 1, 1));
    }

    @Test
    void as0hDe1DeJaneiroEmBrasiliaOCicloViraEAFranquiaVoltaCheia() {
        // 2027-01-01T03:00Z = 01/01 00:00 em Brasília.
        var saldo = dezembroTodoUsado();
        var creditos = em("2027-01-01T03:00:00Z", saldo, 5);

        var reserva = creditos.reservar();

        assertThat(reserva.deMensal()).isEqualTo(1);
        assertThat(saldo.getCicloInicio()).isEqualTo(LocalDate.of(2027, 1, 1));
        assertThat(saldo.getCicloFim()).isEqualTo(LocalDate.of(2027, 1, 31));
        assertThat(saldo.getUsadosNoCiclo()).isEqualTo(1);
        assertThat(creditos.saldo().renovaEm()).isEqualTo(LocalDate.of(2027, 2, 1));
    }

    @Test
    void cicloQueVirouEntreAReservaEOAcertoNaoCobraOExcedenteDoAvulso() {
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        saldo.devolverAoAvulso(10, Instant.parse("2026-12-01T12:00:00Z")); // avulso comprado
        var dezembro = em("2027-01-01T02:59:00Z", saldo, 5);
        var janeiro = em("2027-01-01T03:01:00Z", saldo, 5);

        var reserva = dezembro.reservar();
        janeiro.reservar(); // outra mensagem vira o ciclo antes do acerto

        assertThat(janeiro.liquidar(reserva, 4)).isEqualTo(1);
        assertThat(saldo.getSaldoAvulso()).isEqualTo(10);
        assertThat(saldo.getUsadosNoCiclo()).isEqualTo(1);
    }

    @Test
    void aMensagemReservaOTetoOuOQueSobraEOAcertoDevolveOResto() {
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        saldo.devolverAoAvulso(50, Instant.parse("2026-12-01T12:00:00Z"));
        var creditos = em("2026-12-15T15:00:00Z", saldo, 400);

        var primeira = creditos.reservarMensagem();
        var segunda = creditos.reservarMensagem();
        assertThat(primeira.total()).isEqualTo(CreditosDoAgente.CREDITOS_POR_MENSAGEM);
        assertThat(segunda.total()).isEqualTo(150);
        assertThatThrownBy(creditos::reservarMensagem).isInstanceOf(ConflictException.class);

        assertThat(creditos.liquidar(primeira, 3)).isEqualTo(3);
        assertThat(creditos.liquidar(segunda, 1)).isEqualTo(1);
        assertThat(saldo.getUsadosNoCiclo()).isEqualTo(4);
        assertThat(saldo.getSaldoAvulso()).isEqualTo(50);
    }

    @Test
    void cicloQueVirouDevolveSoOQueSobrouDoAvulso() {
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        saldo.devolverAoAvulso(500, Instant.parse("2026-12-01T12:00:00Z"));
        var reserva = em("2027-01-01T02:59:00Z", saldo, 0).reservarMensagem();
        var janeiro = em("2027-01-01T03:01:00Z", saldo, 0);
        janeiro.reservar();

        assertThat(janeiro.liquidar(reserva, 30)).isEqualTo(30);
        assertThat(saldo.getSaldoAvulso()).isEqualTo(469);
    }

    @Test
    void haTetoDeTurnosSimultaneosPorConsultoria() {
        var creditos = em("2026-12-15T15:00:00Z", dezembroTodoUsado(), 5);
        TenantContext.executarComo(UUID.randomUUID(), () -> {
            var vagas = new ArrayList<CreditosDoAgente.Vaga>();
            for (int i = 0; i < CreditosDoAgente.TURNOS_SIMULTANEOS_POR_CONSULTORIA; i++) vagas.add(creditos.ocuparTurno());
            assertThatThrownBy(creditos::ocuparTurno).isInstanceOf(ConflictException.class);
            TenantContext.executarComo(UUID.randomUUID(), creditos::ocuparTurno); // a outra consultoria não é afetada
            vagas.getFirst().close();
            creditos.ocuparTurno();
            return null;
        });
    }

    @Test
    void semFranquiaConfiguradaNaoHaCreditoMensal() {
        // Padrão 0 (decisão de preço do Gustavo pendente): só o saldo avulso paga mensagem.
        var saldo = new AgenteSaldo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), Instant.parse("2026-12-01T12:00:00Z"));
        var creditos = em("2026-12-15T15:00:00Z", saldo, new AgenteProperties().getFranquiaMensalPadrao());

        assertThatThrownBy(creditos::reservar).isInstanceOf(ConflictException.class);
    }
}
