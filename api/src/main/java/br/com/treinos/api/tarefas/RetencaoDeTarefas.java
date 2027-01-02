package br.com.treinos.api.tarefas;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;

/** Tarefa concluída sai 90 dias depois de concluída, uma consultoria por transação. */
@Component
public class RetencaoDeTarefas {

    static final Duration PRAZO = Duration.ofDays(90);

    private final ConsultoriaRepository consultorias;
    private final TarefaRepository tarefas;
    private final TransactionTemplate transacao;
    private final boolean agendada;

    public RetencaoDeTarefas(ConsultoriaRepository consultorias, TarefaRepository tarefas, PlatformTransactionManager transacoes,
                             @Value("${treinos.tarefas.limpeza-agendada:true}") boolean agendada) {
        this.consultorias = consultorias;
        this.tarefas = tarefas;
        this.transacao = new TransactionTemplate(transacoes);
        this.agendada = agendada;
    }

    @Scheduled(cron = "0 20 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        if (agendada) {
            limpar(Instant.now());
        }
    }

    /** Devolve quantas saíram. */
    public int limpar(Instant agora) {
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            Integer apagadas = TenantContext.executarComo(c.getId(), () -> transacao.execute(status ->
                    tarefas.apagarConcluidasAntes(c.getId(), agora.minus(PRAZO))));
            total += apagadas == null ? 0 : apagadas;
        }
        return total;
    }
}
