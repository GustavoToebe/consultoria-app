package br.com.treinos.api.comunidade;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Fecha, de hora em hora, o resultado dos desafios cuja tolerância de 48 h acabou, uma consultoria por vez dentro do
 * {@link TenantContext}. Atrasar não muda o resultado: o treino que chegou depois do prazo já não contava. Só a contagem vai a log.
 */
@Component
class ApuracaoDosDesafios {

    private static final Logger LOG = LoggerFactory.getLogger(ApuracaoDosDesafios.class);

    private final DesafiosService desafios;
    private final ConsultoriaRepository consultorias;

    ApuracaoDosDesafios(DesafiosService desafios, ConsultoriaRepository consultorias) {
        this.desafios = desafios;
        this.consultorias = consultorias;
    }

    @Scheduled(cron = "0 10 * * * *", zone = Fuso.ID)
    void apurarDeHoraEmHora() {
        apurar(Instant.now());
    }

    /** Devolve quantos desafios foram encerrados; a falha de uma consultoria não para as outras. */
    int apurar(Instant agora) {
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            try {
                total += TenantContext.executarComo(c.getId(), () -> desafios.encerrarVencidos(agora));
            } catch (RuntimeException e) {
                LOG.warn("Apuração de desafios falhou ({}).", e.getClass().getSimpleName());
            }
        }
        if (total > 0) {
            LOG.info("Desafios encerrados: {}.", total);
        }
        return total;
    }
}
