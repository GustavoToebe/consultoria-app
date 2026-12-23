package br.com.treinos.api.integracao;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/**
 * Apaga, uma vez por dia, os pedidos à Central encerrados há 90 dias ({@code ENTREGUE} e {@code FALHOU}; o mesmo prazo da tela "Logs"
 * da Central, de onde sai o reenvio). Nunca um {@code PENDENTE}. Vale com a integração desligada. Nada em log.
 */
@Component
public class LimpezaDaSaidaDaCentral {

    static final Duration RETENCAO = Duration.ofDays(90);

    private final IntegracaoRepositorio repositorio;
    private final boolean agendada;

    public LimpezaDaSaidaDaCentral(IntegracaoRepositorio repositorio,
                                   @Value("${treinos.integracao.saida-agendada:true}") boolean agendada) {
        this.repositorio = repositorio;
        this.agendada = agendada;
    }

    @Scheduled(cron = "0 45 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        if (agendada) {
            limpar(Instant.now());
        }
    }

    /** Apaga os encerrados com mais de {@link #RETENCAO}; devolve quantos saíram. */
    public int limpar(Instant agora) {
        return repositorio.apagarSaidasEncerradas(agora.minus(RETENCAO));
    }
}
