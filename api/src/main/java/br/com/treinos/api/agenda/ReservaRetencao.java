package br.com.treinos.api.agenda;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;

/**
 * Retenção (LGPD): apaga as retenções de horário vencidas e, 90 dias depois do atendimento, a reserva (nome, WhatsApp e
 * e-mail), tirando também o nome do título do evento, que continua na agenda do membro. O contato no CRM segue a regra das
 * inscrições. Uma consultoria por vez, cada uma na própria transação.
 */
@Component
public class ReservaRetencao {

    static final Duration PRAZO = Duration.ofDays(90);

    private final ConsultoriaRepository consultorias;
    private final ReservaRepository reservas;
    private final EventoAgendaRepository eventos;
    private final TransactionTemplate transacao;

    public ReservaRetencao(ConsultoriaRepository consultorias, ReservaRepository reservas, EventoAgendaRepository eventos,
                           PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.reservas = reservas;
        this.eventos = eventos;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = "0 55 3 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        limpar(Instant.now());
    }

    /** Aplica as duas regras no instante {@code agora}; devolve quantas reservas saíram. */
    public int limpar(Instant agora) {
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            Integer apagadas = TenantContext.executarComo(c.getId(), () -> transacao.execute(status -> limparDa(agora)));
            total += apagadas == null ? 0 : apagadas;
        }
        return total;
    }

    private int limparDa(Instant agora) {
        var vencidas = reservas.vencidas(agora, agora.minus(PRAZO));
        for (Reserva r : vencidas) {
            if (r.getEventoId() != null) {
                eventos.findById(r.getEventoId()).ifPresent(e -> e.definirConteudo(e.getAgendaId(), "Reserva", e.getDescricao(),
                        e.getLocal(), e.getDataInicio(), e.getHoraInicio(), e.getDuracaoMinutos()));
            }
        }
        reservas.deleteAll(vencidas);
        return vencidas.size();
    }
}
