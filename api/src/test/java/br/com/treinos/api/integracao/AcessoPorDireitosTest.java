package br.com.treinos.api.integracao;

import br.com.treinos.api.conta.DireitosLocais;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Regra do contrato: liberado = acessoLiberado E (agora − confirmadoEm) ≤ tolerância; antes dela, o corte do teste encerrado. */
class AcessoPorDireitosTest {

    private static final Instant AGORA = Instant.parse("2026-10-13T12:00:00Z");

    private static DireitosLocais direitos(boolean liberado, String motivo, Instant confirmadoEm) {
        return new DireitosLocais(UUID.randomUUID(), UUID.randomUUID(), 1, liberado ? "ATIVA" : "BLOQUEADA", liberado, motivo,
                null, "pro", "Profissional", Map.of(), List.of(), confirmadoEm);
    }

    @Test
    void semLinhaFicaLiberado() {
        assertThat(AcessoPorDireitos.avaliar(null, AGORA, 72).liberado()).isTrue();
    }

    @Test
    void liberadoEConfirmadoDentroDaToleranciaLibera() {
        assertThat(AcessoPorDireitos.avaliar(direitos(true, null, AGORA.minus(72, ChronoUnit.HOURS)), AGORA, 72).liberado()).isTrue();
    }

    @Test
    void confirmacaoAlemDaToleranciaBloqueia() {
        var decisao = AcessoPorDireitos.avaliar(direitos(true, null, AGORA.minus(73, ChronoUnit.HOURS)), AGORA, 72);
        assertThat(decisao.liberado()).isFalse();
        assertThat(decisao.motivo()).contains("confirmar o plano");
    }

    @Test
    void acessoNaoLiberadoBloqueiaComOuSemMotivo() {
        var comMotivo = AcessoPorDireitos.avaliar(direitos(false, "Inadimplência", AGORA), AGORA, 72);
        assertThat(comMotivo.liberado()).isFalse();
        assertThat(comMotivo.motivo()).contains("suspenso").contains("Inadimplência");
        assertThat(AcessoPorDireitos.avaliar(direitos(false, " ", AGORA), AGORA, 72).motivo()).contains("suspenso");
    }

    // ---- teste encerrado (14/12/2026): vale sem a chave global, sem tolerância e sem confirmadoEm fresco ----

    /** 21/12/2026 00:00 em Brasília (03:00Z): dia do bloqueio dos clientes em teste desde 14/12. */
    private static final Instant DIA_DO_CORTE = Instant.parse("2026-12-21T03:00:00Z");
    private static final Instant CONFIRMADO_HA_MUITO = Instant.parse("2026-12-01T00:00:00Z");

    private static DireitosLocais teste(String situacao, boolean liberado, String motivo, LocalDate vigenteAte) {
        return doPlano("TESTE", situacao, liberado, motivo, vigenteAte);
    }

    private static DireitosLocais doPlano(String plano, String situacao, boolean liberado, String motivo, LocalDate vigenteAte) {
        return new DireitosLocais(UUID.randomUUID(), null, 1, situacao, liberado, motivo, vigenteAte, plano, "Plano",
                Map.of(), List.of(), CONFIRMADO_HA_MUITO);
    }

    @Test
    void atrasoDoPagamentoTemCodigoMensagemPropriaESoValeComAChave() {
        var atraso = teste("BLOQUEADA", false, "ATRASO_PAGAMENTO", null);
        var decisao = AcessoPorDireitos.avaliar(atraso, DIA_DO_CORTE, 72, true);
        assertThat(decisao.liberado()).isFalse();
        assertThat(decisao.bloqueio()).isEqualTo("ATRASO_PAGAMENTO");
        assertThat(decisao.motivo()).contains("administrador").doesNotContain("ATRASO_");
        assertThat(AcessoPorDireitos.avaliar(atraso, DIA_DO_CORTE, 72, false).liberado()).isTrue();
    }

    @Test
    void trialVencidoDeOutroPlanoNaoExpiraSozinho() {
        // Contrato 6.7.1: TRIAL criado pelo operador (outro plano) só bloqueia pela Central; o corte local é só do plano TESTE.
        var outro = doPlano("PRO", "TRIAL", true, null, LocalDate.of(2026, 12, 1));
        assertThat(AcessoPorDireitos.avaliar(outro, DIA_DO_CORTE, 72, false).liberado()).isTrue();
        assertThat(AcessoPorDireitos.avaliar(outro, DIA_DO_CORTE, 72, false).bloqueio()).isNull();
        assertThat(AcessoPorDireitos.avaliar(doPlano("TESTE", "TRIAL", true, null, LocalDate.of(2026, 12, 1)), DIA_DO_CORTE, 72, false)
                .bloqueio()).isEqualTo(AcessoPorDireitos.TESTE_ENCERRADO);
    }

    @Test
    void trialVencidoBloqueiaSemAChaveComOCodigoDoTeste() {
        var decisao = AcessoPorDireitos.avaliar(teste("TRIAL", true, null, LocalDate.of(2026, 12, 20)), DIA_DO_CORTE, 72, false);
        assertThat(decisao.liberado()).isFalse();
        assertThat(decisao.bloqueio()).isEqualTo(AcessoPorDireitos.TESTE_ENCERRADO);
        assertThat(decisao.soAssinatura()).isFalse();
    }

    @Test
    void trialNoUltimoDiaVigenteLiberaPeloDiaDeBrasilia() {
        DireitosLocais ate20 = teste("TRIAL", true, null, LocalDate.of(2026, 12, 20));
        // 02:59Z do dia 21 ainda é 20/12 em Brasília: último dia válido, inclusive.
        assertThat(AcessoPorDireitos.avaliar(ate20, Instant.parse("2026-12-21T02:59:00Z"), 72, false).liberado()).isTrue();
        assertThat(AcessoPorDireitos.avaliar(teste("TRIAL", true, null, LocalDate.of(2026, 12, 21)), DIA_DO_CORTE, 72, false)
                .liberado()).isTrue();
    }

    @Test
    void trialSemVigenteAteLibera() {
        assertThat(AcessoPorDireitos.avaliar(teste("TRIAL", true, null, null), DIA_DO_CORTE, 72, false).liberado()).isTrue();
    }

    @Test
    void bloqueadaComTesteEncerradoBloqueiaSemAChave() {
        var decisao = AcessoPorDireitos.avaliar(teste("BLOQUEADA", false, "TESTE_ENCERRADO", null), DIA_DO_CORTE, 72, false);
        assertThat(decisao.liberado()).isFalse();
        assertThat(decisao.bloqueio()).isEqualTo(AcessoPorDireitos.TESTE_ENCERRADO);
        // Com a chave ligada o código do teste continua vencendo a mensagem genérica.
        assertThat(AcessoPorDireitos.avaliar(teste("BLOQUEADA", false, "TESTE_ENCERRADO", null), DIA_DO_CORTE, 72, true).bloqueio())
                .isEqualTo(AcessoPorDireitos.TESTE_ENCERRADO);
    }

    @Test
    void chaveDesligadaNaoAfetaLinhasForaDoTeste() {
        // Bloqueada por outro motivo, confirmação vencida e TRIAL de outro estado: sem a chave, nada muda.
        assertThat(AcessoPorDireitos.avaliar(teste("BLOQUEADA", false, "INADIMPLENCIA", null), DIA_DO_CORTE, 72, false).liberado())
                .isTrue();
        assertThat(AcessoPorDireitos.avaliar(teste("ATIVA", true, null, LocalDate.of(2026, 12, 1)), DIA_DO_CORTE, 72, false)
                .liberado()).isTrue();
        assertThat(AcessoPorDireitos.avaliar(teste("INADIMPLENTE", false, null, LocalDate.of(2026, 12, 1)), DIA_DO_CORTE, 72, false)
                .liberado()).isTrue();
        // Com a chave, a regra antiga segue igual (sem código estruturado).
        var comChave = AcessoPorDireitos.avaliar(teste("ATIVA", true, null, null), DIA_DO_CORTE, 72, true);
        assertThat(comChave.liberado()).isFalse();
        assertThat(comChave.bloqueio()).isNull();
        assertThat(comChave.motivo()).contains("confirmar o plano");
    }
}
