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
import java.util.UUID;

/**
 * Fecha, de hora em hora, o resultado dos desafios cuja tolerância de 48 h acabou, uma consultoria por vez dentro do
 * {@link TenantContext} e um desafio por transação. Atrasar não muda o resultado: o que chegou ou foi concluído depois do prazo não
 * conta. Limite: o banco não guarda o instante da conclusão, só o da última gravação ({@code atualizado_em}); treino concluído a
 * tempo e editado depois do prazo, antes de o resultado congelar, deixa de contar. Só a contagem vai a log. A mesma volta descarta
 * os envios de vídeo de campeonato abandonados; o campeonato de marca não fecha aqui.
 */
@Component
class ApuracaoDosDesafios {

    private static final Logger LOG = LoggerFactory.getLogger(ApuracaoDosDesafios.class);

    private final DesafiosService desafios;
    private final ConsultoriaRepository consultorias;
    private final TentativasService tentativas;

    ApuracaoDosDesafios(DesafiosService desafios, ConsultoriaRepository consultorias, TentativasService tentativas) {
        this.tentativas = tentativas;
        this.desafios = desafios;
        this.consultorias = consultorias;
    }

    @Scheduled(cron = "0 10 * * * *", zone = Fuso.ID)
    void apurarDeHoraEmHora() {
        apurar(Instant.now());
    }

    /** Devolve quantos desafios foram encerrados; a falha de um não desfaz nem para os outros. */
    int apurar(Instant agora) {
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            try {
                TenantContext.executarComo(c.getId(), () -> tentativas.limparAbandonados(agora));
            } catch (RuntimeException e) {
                falhou(e);
            }
            try {
                for (UUID id : TenantContext.executarComo(c.getId(), () -> desafios.terminados(agora))) {
                    try {
                        total += TenantContext.executarComo(c.getId(), () -> desafios.encerrar(id, agora)) ? 1 : 0;
                    } catch (RuntimeException e) {
                        falhou(e);
                    }
                }
            } catch (RuntimeException e) {
                falhou(e);
            }
        }
        if (total > 0) {
            LOG.info("Desafios encerrados: {}.", total);
        }
        return total;
    }

    private static void falhou(RuntimeException e) {
        LOG.warn("Apuração de desafios falhou ({}).", e.getClass().getSimpleName());
    }
}
