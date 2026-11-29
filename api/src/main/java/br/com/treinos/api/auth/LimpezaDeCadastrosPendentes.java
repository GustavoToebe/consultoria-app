package br.com.treinos.api.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/**
 * Apaga, uma vez por dia, os pedidos de cadastro de treinador vencidos há 24 h ou mais (e-mail e nomes de quem não confirmou).
 * Só mexe em {@code cadastro_pendente}: nunca em consultoria nem em usuário. Nada em log.
 */
@Component
public class LimpezaDeCadastrosPendentes {

    static final Duration FOLGA = Duration.ofHours(24);

    private final CadastroPendenteRepositorio pendentes;
    private final boolean agendada;

    public LimpezaDeCadastrosPendentes(CadastroPendenteRepositorio pendentes,
                                       @Value("${treinos.cadastro.limpeza-agendada:true}") boolean agendada) {
        this.pendentes = pendentes;
        this.agendada = agendada;
    }

    /** A rotina diária; os testes a desligam ({@code treinos.cadastro.limpeza-agendada=false}) e chamam {@link #limpar} à mão. */
    @Scheduled(cron = "0 30 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        if (agendada) {
            limpar(Instant.now());
        }
    }

    /** Apaga os pedidos com {@code expira_em <= agora - 24 h}; devolve quantos saíram. */
    public int limpar(Instant agora) {
        return pendentes.apagarVencidosAte(agora.minus(FOLGA));
    }
}
