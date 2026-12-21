package br.com.treinos.api.notificacoes;

import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Retenção do sino (decisão 7 do plano): avisos lidos há mais de 90 dias e comunicados encerrados há mais de 90 dias saem de todas as
 * consultorias, uma vez por dia. Aviso não lido fica. Nunca lança: a próxima noite tenta de novo. Nada de texto em log.
 */
@Component
class RetencaoDeNotificacoes {

    static final int DIAS = 90;
    private static final Logger LOG = LoggerFactory.getLogger(RetencaoDeNotificacoes.class);

    private final NotificacaoRepositorio avisos;
    private final ComunicadoRepositorio comunicados;

    RetencaoDeNotificacoes(NotificacaoRepositorio avisos, ComunicadoRepositorio comunicados) {
        this.avisos = avisos;
        this.comunicados = comunicados;
    }

    @Scheduled(cron = "0 55 3 * * *", zone = Fuso.ID)
    void limpar() {
        try {
            int a = avisos.limparLidas(DIAS);
            int c = comunicados.limparEncerrados(DIAS);
            if (a + c > 0) {
                LOG.info("Retenção do sino: {} aviso(s) lido(s) e {} comunicado(s) encerrado(s) removido(s).", a, c);
            }
        } catch (RuntimeException e) {
            LOG.warn("Retenção do sino falhou ({}).", e.getClass().getSimpleName());
        }
    }
}
