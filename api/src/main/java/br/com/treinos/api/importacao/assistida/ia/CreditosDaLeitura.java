package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.agente.AgenteProperties;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import br.com.treinos.api.agente.CustoDoAgente;
import br.com.treinos.api.agente.UsoDoProvedor;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * A leitura com IA (importação assistida, leitura dos editores e laudo de exame) gasta os mesmos créditos do assistente: o saldo
 * da consultoria é o teto do mês. Reserva 1 antes de chamar o provedor e, depois, cobra o custo real pelos preços do modelo de
 * leitura ({@link ConfiguracaoIaImportacao}) ou devolve a reserva quando a chamada não entregou nada. A reserva fica gravada até
 * o acerto: processo morto no meio não prende o crédito ({@link CreditosDoAgente#devolverLeiturasVencidas}).
 */
@Component
public class CreditosDaLeitura {

    /** O código de "sem saldo", o mesmo do assistente: erro da leitura e motivo de ela ter sido feita sem IA. */
    public static final String SEM_SALDO = "CREDITOS_IA_ESGOTADOS";
    private static final Logger LOG = LoggerFactory.getLogger(CreditosDaLeitura.class);

    private final CreditosDoAgente creditos;
    private final AgenteProperties agente;
    private final ConfiguracaoIaImportacao config;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    public CreditosDaLeitura(CreditosDoAgente creditos, AgenteProperties agente, ConfiguracaoIaImportacao config,
                             Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.creditos = creditos;
        this.agente = agente;
        this.config = config;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /**
     * Chamar fora de transação: a linha do saldo só fica travada durante a reserva.
     *
     * @throws br.com.plataforma.comum.web.ConflictException {@link #SEM_SALDO}
     */
    public Reserva reservar() {
        try {
            creditos.garantirLinha();
        } catch (DataAccessException | TransactionException e) {
            // duas primeiras chamadas ao mesmo tempo: a linha da outra já vale
        }
        return creditos.reservar();
    }

    /**
     * Cobra o que o provedor contou; nada contado (a chamada falhou) devolve a reserva. Roda também na leitura cancelada, e uma
     * falha aqui não joga fora o que já foi lido (a reserva fica gravada e volta depois do prazo).
     */
    public void acertar(Reserva reserva, UsoDoProvedor uso) {
        boolean interrompida = Thread.interrupted();
        try {
            transacao.executeWithoutResult(status -> {
                if (UsoDoProvedor.ZERO.equals(uso)) {
                    creditos.devolver(reserva);
                    return;
                }
                long cobrado = creditos.liquidar(reserva, CustoDoAgente.creditos(uso, config.getPrecoEntradaUsdPorMilhao(),
                        config.getPrecoSaidaUsdPorMilhao(), config.getPrecoCacheLeituraUsdPorMilhao(),
                        config.getPrecoCacheEscritaUsdPorMilhao(), agente.getCustoBaseCreditoUsd()));
                auditoria.registrarDoSistema(TenantContext.get(), "LEITURA_IA_COBRADA", "CONSULTORIA", TenantContext.get(),
                        "Leitura com IA: " + cobrado + (cobrado == 1 ? " crédito usado." : " créditos usados."));
            });
        } catch (RuntimeException e) {
            LOG.warn("Acerto dos créditos da leitura falhou ({}).", e.getClass().getSimpleName());
        } finally {
            if (interrompida) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
