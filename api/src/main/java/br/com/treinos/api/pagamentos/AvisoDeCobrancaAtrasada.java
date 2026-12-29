package br.com.treinos.api.pagamentos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.atencao.PagamentoAtrasadoAtencao;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * O push {@code COBRANCA_ATRASADA} da regra de atenção "Pagamento atrasado" (desligada por padrão; N dias, padrão 3, e a exceção
 * por aluno). Rotina diária às 9h30 de Brasília, só com o financeiro e o push ligados, uma consultoria por vez e só com a regra
 * ativa. Para cada cobrança ABERTA vencida de aluno ativo (a renegociada não é ABERTA; a de saída e a mensalidade cobrada pela
 * Kiwify nunca contam), um push por marco, no máximo uma vez por cobrança:
 * <ul>
 * <li>{@code ATRASO_N}: o atraso chegou aos dias da regra (ou da exceção do aluno);</li>
 * <li>{@code ULTIMO_LEMBRETE}: o lembrete DEPOIS foi enviado e ela segue aberta.</li>
 * </ul>
 * O marco em {@code aviso_de_atraso} é gravado na mesma transação em que o push entra na fila, e só se entrou ({@code referencia} =
 * cobrança e marco): repetir a rodada não manda de novo, e quem ainda não podia receber (sem token, preferência desligada) recebe
 * numa rodada seguinte. Quem recebe é quem vê o financeiro do aluno ({@code PushService}). Uma cobrança
 * por transação, com a trava do aluno; nada de nome, valor ou id em log.
 */
@Component
@EnableConfigurationProperties(AvisoDeCobrancaAtrasadaProperties.class)
public class AvisoDeCobrancaAtrasada {

    private static final Logger LOG = LoggerFactory.getLogger(AvisoDeCobrancaAtrasada.class);

    /** O que uma rodada fez (só contagens). {@code executou} falso = financeiro ou push desligado. */
    public record Resultado(boolean executou, int avisos, int falhas) {

        static final Resultado NADA = new Resultado(false, 0, 0);
    }

    private final GeracaoRepositorio consultorias;
    private final PendenciasDeCobrancaRepository pendencias;
    private final CobrancaAlunoRepository cobrancas;
    private final AvisoDeAtrasoRepository avisos;
    private final AlunoRepository alunos;
    private final CobrancaAutomatica automatica;
    private final PagamentoAtrasadoAtencao regra;
    private final PushService push;
    private final PagamentosProperties pagamentos;
    private final AvisoDeCobrancaAtrasadaProperties propriedades;
    private final ContaLocalRepositorio contas;
    private final TransactionTemplate transacao;

    AvisoDeCobrancaAtrasada(GeracaoRepositorio consultorias, PendenciasDeCobrancaRepository pendencias,
                            CobrancaAlunoRepository cobrancas, AvisoDeAtrasoRepository avisos, AlunoRepository alunos,
                            CobrancaAutomatica automatica, PagamentoAtrasadoAtencao regra, PushService push,
                            PagamentosProperties pagamentos, AvisoDeCobrancaAtrasadaProperties propriedades,
                            ContaLocalRepositorio contas, PlatformTransactionManager transacoes) {
        this.contas = contas;
        this.consultorias = consultorias;
        this.pendencias = pendencias;
        this.cobrancas = cobrancas;
        this.avisos = avisos;
        this.alunos = alunos;
        this.automatica = automatica;
        this.regra = regra;
        this.push = push;
        this.pagamentos = pagamentos;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = "0 30 9 * * *", zone = Fuso.ID)
    void rodarAgendado() {
        if (!Boolean.TRUE.equals(propriedades.agendada())) {
            return;
        }
        try {
            Resultado r = rodarSeLigado(LocalDate.now(Fuso.BRASILIA));
            if (r.avisos() + r.falhas() > 0) {
                LOG.info("Pagamento atrasado: {} avisos, {} falhas.", r.avisos(), r.falhas());
            }
        } catch (RuntimeException e) {
            LOG.warn("Aviso de pagamento atrasado falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Com o financeiro ou o push desligado não faz nada. */
    public Resultado rodarSeLigado(LocalDate hoje) {
        if (!pagamentos.habilitado() || !push.habilitado()) {
            return Resultado.NADA;
        }
        int avisados = 0;
        int falhas = 0;
        for (UUID consultoriaId : consultorias.consultoriasDaRotina()) {
            Resultado r = rodarNa(consultoriaId, hoje);
            avisados += r.avisos();
            falhas += r.falhas();
        }
        return new Resultado(true, avisados, falhas);
    }

    /** Uma rodada só numa consultoria, com {@code hoje} (Brasília); regra desligada ou teste grátis encerrado = nada. */
    public Resultado rodarNa(UUID consultoriaId, LocalDate hoje) {
        Optional<PagamentoAtrasadoAtencao.Vigente> vigente = TenantContext.executarComo(consultoriaId, () ->
                transacao.execute(s -> regra.vigente()));
        if (vigente == null || vigente.isEmpty() || contas.testeEncerrado(consultoriaId)) {
            return new Resultado(true, 0, 0);
        }
        // Todas as vencidas: a exceção do aluno pode ter menos dias que a regra.
        List<PendenciasDeCobrancaRepository.Vencida> vencidas = TenantContext.executarComo(consultoriaId, () ->
                transacao.execute(s -> pendencias.vencidas(CobrancaAluno.Situacao.ABERTA, hoje, TipoDeLembrete.DEPOIS,
                        LembreteDeCobranca.Situacao.ENVIADO, true, hoje.minusDays(1), null)));
        int avisados = 0;
        int falhas = 0;
        for (PendenciasDeCobrancaRepository.Vencida v : vencidas == null ? List.<PendenciasDeCobrancaRepository.Vencida>of() : vencidas) {
            try {
                Integer n = TenantContext.executarComo(consultoriaId, () -> transacao.execute(s ->
                        processar(consultoriaId, v.getCobrancaId(), v.getAlunoId(), v.getEnviadoEm() != null, vigente.get(),
                                hoje)));
                avisados += n == null ? 0 : n;
            } catch (RuntimeException e) {
                falhas++;
                LOG.warn("Aviso de pagamento atrasado não concluído para uma cobrança ({}).", e.getClass().getSimpleName());
            }
        }
        return new Resultado(true, avisados, falhas);
    }

    private int processar(UUID consultoriaId, UUID cobrancaId, UUID alunoId, boolean lembreteEnviado,
                          PagamentoAtrasadoAtencao.Vigente vigente, LocalDate hoje) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElse(null);
        if (aluno == null || !aluno.isAtivo() || aluno.isAnonimizado()) {
            return 0;
        }
        // Relida sob a trava do aluno: quitar, cancelar ou renegociar depois da lista vence.
        CobrancaAluno cobranca = cobrancas.findById(cobrancaId).orElse(null);
        if (cobranca == null || cobranca.getSituacao() != CobrancaAluno.Situacao.ABERTA || !cobranca.getVencimento().isBefore(hoje)
                || cobranca.getTipo() == CobrancaAluno.Tipo.SAIDA || automatica.eh(cobranca)) {
            return 0;
        }
        Optional<Integer> dias = regra.diasPara(vigente, alunoId);
        if (dias.isEmpty()) {
            return 0;
        }
        int atraso = (int) ChronoUnit.DAYS.between(cobranca.getVencimento(), hoje);
        int enviados = 0;
        if (atraso >= dias.get() && avisar(consultoriaId, cobranca, alunoId, AvisoDeAtraso.ATRASO_N, atraso)) {
            enviados++;
        }
        if (lembreteEnviado && avisar(consultoriaId, cobranca, alunoId, AvisoDeAtraso.ULTIMO_LEMBRETE, null)) {
            enviados++;
        }
        return enviados;
    }

    /**
     * Põe o push na fila e grava o marco só se alguém o recebeu (sem token, com a preferência desligada ou sem quem receba, o marco
     * não é gravado e a próxima rodada tenta de novo); falso = já avisado ou ninguém recebeu.
     */
    private boolean avisar(UUID consultoriaId, CobrancaAluno cobranca, UUID alunoId, String marco, Integer dias) {
        if (avisos.existsByCobrancaIdAndMarco(cobranca.getId(), marco)
                || push.enfileirarCobrancaAtrasada(consultoriaId, alunoId, cobranca.getId(), referencia(cobranca.getId(), marco), dias) == 0) {
            return false;
        }
        avisos.saveAndFlush(new AvisoDeAtraso(cobranca.getId(), alunoId, marco, Instant.now()));
        return true;
    }

    /** Uma referência estável por cobrança e marco: a fila não junta dois marcos da mesma cobrança num só. */
    static UUID referencia(UUID cobrancaId, String marco) {
        return UUID.nameUUIDFromBytes((cobrancaId + ":" + marco).getBytes(StandardCharsets.UTF_8));
    }
}
