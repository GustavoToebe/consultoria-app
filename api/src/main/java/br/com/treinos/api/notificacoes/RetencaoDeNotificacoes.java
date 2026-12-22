package br.com.treinos.api.notificacoes;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;

/**
 * Retenção do sino (decisões do Gustavo de 21/12): avisos lidos há mais de 90 dias e não lidos criados há mais de 180 saem, uma consultoria por vez na própria
 * transação dentro do {@link TenantContext} (o {@code delete} também leva a consultoria), como {@code AvisosDeCompromissoRetencao};
 * comunicados encerrados há mais de 90 dias saem da tabela global. Roda uma vez por dia; só as contagens vão a
 * log, nunca texto. Nunca lança: a próxima noite tenta de novo.
 */
@Component
class RetencaoDeNotificacoes {

    static final int DIAS = 90;
    static final int DIAS_NAO_LIDA = 180;
    private static final Logger LOG = LoggerFactory.getLogger(RetencaoDeNotificacoes.class);

    private final NotificacaoRepositorio avisos;
    private final ComunicadoRepositorio comunicados;
    private final ConsultoriaRepository consultorias;
    private final TransactionTemplate transacao;
    private final boolean agendada;

    RetencaoDeNotificacoes(NotificacaoRepositorio avisos, ComunicadoRepositorio comunicados, ConsultoriaRepository consultorias,
                           PlatformTransactionManager transacoes,
                           @Value("${treinos.notificacoes.limpeza-agendada:true}") boolean agendada) {
        this.avisos = avisos;
        this.comunicados = comunicados;
        this.consultorias = consultorias;
        this.transacao = new TransactionTemplate(transacoes);
        this.agendada = agendada;
    }

    /** A rotina diária; os testes a desligam ({@code treinos.notificacoes.limpeza-agendada=false}) e chamam {@link #limpar} à mão. */
    @Scheduled(cron = "0 55 3 * * *", zone = Fuso.ID)
    void limparDiariamente() {
        if (!agendada) {
            return;
        }
        try {
            limpar(Instant.now());
        } catch (RuntimeException e) {
            LOG.warn("Retenção do sino falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Apaga os lidos há 90 dias, os não lidos há 180 e os comunicados encerrados antes disso; devolve quantos saíram. */
    int limpar(Instant agora) {
        Instant limite = agora.minus(Duration.ofDays(DIAS));
        Instant limiteNaoLida = agora.minus(Duration.ofDays(DIAS_NAO_LIDA));
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            Integer apagados = TenantContext.executarComo(c.getId(), () -> transacao.execute(status -> avisos.limpar(c.getId(), limite, limiteNaoLida)));
            total += apagados == null ? 0 : apagados;
        }
        int encerrados = comunicados.limparEncerrados(DIAS);
        if (total + encerrados > 0) {
            LOG.info("Retenção do sino: {} aviso(s) antigo(s) e {} comunicado(s) encerrado(s) removido(s).", total, encerrados);
        }
        return total + encerrados;
    }
}
