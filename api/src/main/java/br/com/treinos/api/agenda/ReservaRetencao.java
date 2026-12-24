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

import br.com.treinos.api.web.Fuso;

/**
 * Retenção (LGPD): apaga as retenções de horário vencidas e, 90 dias depois do atendimento, a reserva (nome, WhatsApp e
 * e-mail) e o evento dela, pelo horário atual do evento. O evento que o treinador transformou em série é dele e fica, só sem
 * o nome. O contato no CRM segue a regra das inscrições. Uma consultoria por vez, cada uma na própria transação.
 */
@Component
public class ReservaRetencao {

    static final Duration PRAZO = Duration.ofDays(90);

    private final ConsultoriaRepository consultorias;
    private final ReservaRepository reservas;
    private final EventoAgendaRepository eventos;
    private final ReservaDoAluno pessoa;
    private final TransactionTemplate transacao;

    public ReservaRetencao(ConsultoriaRepository consultorias, ReservaRepository reservas, EventoAgendaRepository eventos,
                           ReservaDoAluno pessoa, PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.reservas = reservas;
        this.eventos = eventos;
        this.pessoa = pessoa;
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
        consultorias.travar(TenantContext.get());
        Instant corte = agora.minus(PRAZO);
        int total = 0;
        for (Reserva r : reservas.aLimpar(agora, corte)) {
            if (r.getSituacao() != Reserva.Situacao.PENDENTE) {
                EventoAgenda e = r.getEventoId() == null ? null : eventos.findById(r.getEventoId()).orElse(null);
                if (!(e == null ? r.getFim() : fimDe(e)).isBefore(corte)) {
                    continue;
                }
                pessoa.tirarNome(r);
                if (e != null && !e.repete()) {
                    eventos.delete(e);
                }
            }
            reservas.delete(r);
            total++;
        }
        return total;
    }

    /** Fim do evento como está hoje; numa série, o da primeira ocorrência. */
    private static Instant fimDe(EventoAgenda e) {
        return e.isDiaInteiro() ? e.getDataInicio().plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant()
                : e.getDataInicio().atTime(e.getHoraInicio()).atZone(Fuso.BRASILIA).toInstant()
                        .plus(Duration.ofMinutes(e.getDuracaoMinutos()));
    }
}
