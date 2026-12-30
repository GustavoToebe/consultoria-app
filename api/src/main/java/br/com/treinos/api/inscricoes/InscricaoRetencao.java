package br.com.treinos.api.inscricoes;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.pagamentos.LinkPreAceiteService;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Retenção (LGPD, decisão de 19/10): inscrição recusada ou desistente, parada há mais de 180 dias, é apagada com as
 * notas; a de quem pagou pelo link (ou tem pagamento em conferência) fica só com a identificação e o
 * pagamento. A aceita virou aluno e segue as regras do aluno. Roda uma vez por dia, uma consultoria por vez, cada uma na
 * própria transação dentro do {@link TenantContext} (o {@code delete} também leva a consultoria explícita). Não conta
 * nada em log além do total.
 */
@Component
public class InscricaoRetencao {

    static final Duration PRAZO = Duration.ofDays(180);

    private static final List<TipoEvento> EVENTOS_DO_PAGAMENTO = List.of(TipoEvento.PAGAMENTO, TipoEvento.COBRANCA_ONLINE_GERADA,
            TipoEvento.COBRANCA_ONLINE_CANCELADA, TipoEvento.PAGAMENTO_ONLINE_CONFIRMADO);
    /** A lista nunca vai vazia ao {@code not in}. */
    private static final UUID NENHUMA = new UUID(0, 0);

    private final ConsultoriaRepository consultorias;
    private final InscricaoRepository inscricoes;
    private final LinkPreAceiteService links;
    private final TransactionTemplate transacao;

    public InscricaoRetencao(ConsultoriaRepository consultorias, InscricaoRepository inscricoes,
                             LinkPreAceiteService links, PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.inscricoes = inscricoes;
        this.links = links;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = "0 35 3 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        limpar(Instant.now().minus(PRAZO));
    }

    /** Apaga as recusadas e desistentes com {@code atualizada_em} antes de {@code limite}; devolve quantas saíram. */
    public int limpar(Instant limite) {
        int total = 0;
        for (Consultoria c : consultorias.findAll()) {
            Integer apagadas = TenantContext.executarComo(c.getId(), () -> transacao.execute(status ->
                    limparDa(c.getId(), limite)));
            total += apagadas == null ? 0 : apagadas;
        }
        return total;
    }

    private int limparDa(UUID consultoria, Instant limite) {
        var encerradas = SituacaoInscricao.ENCERRADAS_SEM_ALUNO;
        List<UUID> emConferencia = new ArrayList<>(links.inscricoesEmConferencia());
        emConferencia.add(NENHUMA);
        int apagadas = inscricoes.apagarEncerradas(consultoria, encerradas, limite, emConferencia);
        inscricoes.apagarNotasDasEncerradas(consultoria, encerradas, limite);
        inscricoes.apagarRetornosDasEncerradas(consultoria, encerradas, limite);
        inscricoes.apagarEventosDasEncerradas(consultoria, encerradas, limite, EVENTOS_DO_PAGAMENTO);
        inscricoes.apagarContatosDasEncerradas(consultoria, encerradas, limite);
        inscricoes.reduzirEncerradas(consultoria, encerradas, limite);
        return apagadas;
    }
}
