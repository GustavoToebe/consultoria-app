package br.com.treinos.api.agente;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;

/**
 * Retenção das conversas do assistente (texto de pergunta e resposta, rascunho de antes de cada alteração): cada mensagem sai 90 dias
 * depois de escrita (alterações em cascata), mesmo em conversa ainda usada, e a conversa antiga sem mensagem sai junto. Uma consultoria por vez, cada uma na própria transação dentro do {@link TenantContext},
 * como as outras limpezas diárias. Depois da limpeza, em transação própria, apura o resultado das propostas. Só o total é
 * devolvido; em log, no máximo a classe de um erro.
 */
@Component
public class AgenteRetencao {

    private static final Logger LOG = LoggerFactory.getLogger(AgenteRetencao.class);

    private final ConsultoriaRepository consultorias;
    private final ConversasDoAgente conversas;
    private final PropostasDoAgente propostas;
    private final AgenteProperties propriedades;
    private final TransactionTemplate transacao;

    public AgenteRetencao(ConsultoriaRepository consultorias, ConversasDoAgente conversas, AgenteProperties propriedades,
                          PlatformTransactionManager transacoes, PropostasDoAgente propostas) {
        this.propostas = propostas;
        this.consultorias = consultorias;
        this.conversas = conversas;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** A rotina diária; os testes a desligam ({@code treinos.agente.retencao-agendada=false}) e chamam {@link #limpar} à mão. */
    @Scheduled(cron = "0 20 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        if (propriedades.isRetencaoAgendada()) {
            limpar(Instant.now());
        }
    }

    /** Apaga o que foi escrito há mais que {@code retencaoDias}; devolve quantas conversas saíram. */
    public int limpar(Instant agora) {
        Instant limite = agora.minus(Duration.ofDays(propriedades.getRetencaoDias()));
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            Integer apagadas = TenantContext.executarComo(c.getId(), () -> transacao.execute(status -> conversas.apagarAntesDe(limite)));
            total += apagadas == null ? 0 : apagadas;
            // à parte e depois: não mexe no que a limpeza apagou em cascata, e uma falha aqui não a desfaz nem para as outras
            try {
                TenantContext.executarComo(c.getId(), () -> transacao.execute(status -> {
                    propostas.apurar(agora);
                    return null;
                }));
            } catch (RuntimeException e) {
                LOG.warn("Falha ao apurar o resultado das propostas: {}", e.getClass().getSimpleName());
            }
        }
        return total;
    }
}
