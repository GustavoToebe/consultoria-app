package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.FilaDeCancelamentoAsaas.Pendente;
import br.com.treinos.api.pagamentos.provedor.AsaasCliente;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Worker da fila de cancelamento no Asaas: resolve a cobrança que ficou órfã para ninguém pagá-la. O treinador nunca espera nem
 * falha por isso: a operação dele só grava o pedido na fila. Antes de tudo consulta {@code GET /payments/{id}} (fora de
 * transação) e decide pela situação de lá:
 * <ul>
 * <li>pendente ou vencida: {@code DELETE}; se o Asaas recusar, tenta de novo (a próxima consulta diz por quê);</li>
 * <li>paga, contestada ou com estorno pedido ou em andamento: nunca apaga; grava o aviso como o webhook faria e conclui a linha, e o conciliador dá a baixa ou manda
 * para CONFERIR;</li>
 * <li>estornada, apagada ou inexistente (404): conclui;</li>
 * <li>em análise, situação desconhecida ou chave recusada (401/403): tenta de novo, sem desistir.</li>
 * </ul>
 * Nada desiste: 5xx, rede, recusa do pedido de exclusão e subconta sem chave tentam de novo, com espera crescente de até 1 h
 * (com a chave de uma conta nova, o 404 conclui).
 * Nunca loga id, chave nem corpo.
 */
@Component
public class CancelamentoDeCobrancaAsaas {

    private static final Logger LOG = LoggerFactory.getLogger(CancelamentoDeCobrancaAsaas.class);

    static final int TAMANHO_DO_LOTE = 20;
    static final int RESERVA_EM_SEGUNDOS = 120;
    private static final long ESPERA_MAXIMA = 3600;
    private static final Set<String> APAGAVEIS = Set.of("PENDING", "OVERDUE");
    private static final Set<String> COM_PAGAMENTO = Set.of("RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH",
            "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "REFUND_REQUESTED",
            "REFUND_IN_PROGRESS");
    private static final Set<String> ENCERRADAS = Set.of("REFUNDED", "DELETED");

    private final FilaDeCancelamentoAsaas fila;
    private final SubcontaAsaasRepository subcontas;
    private final CifraDePagamento cifra;
    private final AsaasCliente asaasCliente;
    private final AvisoDePagamentoRepositorio avisos;
    private final TransactionTemplate transacao;
    private final TransactionTemplate leitura;

    CancelamentoDeCobrancaAsaas(FilaDeCancelamentoAsaas fila, SubcontaAsaasRepository subcontas, CifraDePagamento cifra,
                                AsaasCliente asaasCliente, AvisoDePagamentoRepositorio avisos,
                                PlatformTransactionManager transacoes) {
        this.fila = fila;
        this.subcontas = subcontas;
        this.cifra = cifra;
        this.asaasCliente = asaasCliente;
        this.avisos = avisos;
        this.transacao = new TransactionTemplate(transacoes);
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
    }

    /** Uma rodada: reserva o lote e tenta cada pedido. Devolve quantos reservou. */
    public int processarPendentes() {
        List<Pendente> lote = transacao.execute(st -> fila.reservar(TAMANHO_DO_LOTE, RESERVA_EM_SEGUNDOS));
        if (lote == null || lote.isEmpty()) {
            return 0;
        }
        for (Pendente pedido : lote) {
            try {
                processar(pedido);
            } catch (AsaasCliente.CredencialRecusada e) {
                reagendar(pedido);
            } catch (RuntimeException e) {
                LOG.warn("Cancelamento no Asaas não concluído ({}).", e.getClass().getSimpleName());
                reagendar(pedido);
            }
        }
        return lote.size();
    }

    /** O que aconteceu com a cobrança do Asaas que se quis apagar na hora. */
    enum Desfecho { CANCELADA, COM_PAGAMENTO, FALHOU }

    /**
     * Reajuste em lote: apaga agora, fora de transação, as cobranças do Asaas (id nosso → id de lá), consultando cada uma logo
     * antes. Só a pendente ou vencida é apagada; a paga, em análise ou em situação desconhecida fica. Sem resposta do Asaas, para
     * de chamar: as que faltam ficam como falha, sem somar um tempo limite por aluno.
     * shortcut: uma por vez dentro do pedido do treinador; com centenas de checkouts abertos num plano, ir para a fila.
     */
    Map<UUID, Desfecho> cancelarAgora(UUID consultoriaId, Map<UUID, String> porCobranca) {
        Map<UUID, Desfecho> desfechos = new HashMap<>();
        String apiKey = null;
        try {
            apiKey = porCobranca.isEmpty() ? null : apiKeyDa(consultoriaId);
        } catch (RuntimeException e) {
            // Credencial que não se lê é falha de cancelamento, não do reajuste inteiro.
            LOG.warn("Cancelamento no Asaas sem a chave da subconta ({}).", e.getClass().getSimpleName());
        }
        boolean semResposta = apiKey == null;
        for (var pedido : porCobranca.entrySet()) {
            Desfecho desfecho = Desfecho.FALHOU;
            if (!semResposta) {
                try {
                    desfecho = cancelarUma(apiKey, pedido.getValue());
                } catch (RuntimeException e) {
                    LOG.warn("Cancelamento no Asaas não concluído ({}).", e.getClass().getSimpleName());
                    semResposta = true;
                }
            }
            desfechos.put(pedido.getKey(), desfecho);
        }
        return desfechos;
    }

    private Desfecho cancelarUma(String apiKey, String asaasId) {
        String situacao;
        try {
            situacao = asaasCliente.consultarCobranca(apiKey, asaasId).status().toUpperCase(Locale.ROOT);
        } catch (AsaasCliente.NaoExisteNoProvedor e) {
            return Desfecho.CANCELADA;
        }
        if (APAGAVEIS.contains(situacao)) {
            return asaasCliente.excluirCobranca(apiKey, asaasId) ? Desfecho.CANCELADA : Desfecho.FALHOU;
        }
        return ENCERRADAS.contains(situacao) ? Desfecho.CANCELADA : Desfecho.COM_PAGAMENTO;
    }

    private void processar(Pendente pedido) {
        String apiKey = apiKeyDa(pedido.consultoriaId());
        if (apiKey == null) {
            reagendar(pedido);
            return;
        }
        String situacao;
        try {
            situacao = asaasCliente.consultarCobranca(apiKey, pedido.asaasCobrancaId()).status().toUpperCase(Locale.ROOT);
        } catch (AsaasCliente.NaoExisteNoProvedor e) {
            fila.concluir(pedido.id());
            return;
        }
        if (APAGAVEIS.contains(situacao)) {
            if (asaasCliente.excluirCobranca(apiKey, pedido.asaasCobrancaId())) {
                fila.concluir(pedido.id());
            } else {
                reagendar(pedido);
            }
        } else if (COM_PAGAMENTO.contains(situacao)) {
            registrarPagamento(pedido, situacao);
        } else if (ENCERRADAS.contains(situacao)) {
            fila.concluir(pedido.id());
        } else {
            reagendar(pedido);
        }
    }

    /** O mesmo aviso do webhook (idempotente por transação), na transação que conclui a linha: a referência é a nossa cobrança. */
    private void registrarPagamento(Pendente pedido, String situacao) {
        String hash = AvisoInfinitePayService.sha256(
                (pedido.asaasCobrancaId() + ":" + situacao).getBytes(StandardCharsets.UTF_8));
        Boolean concluiu = transacao.execute(st -> {
            avisos.registrar(pedido.consultoriaId(), ProvedorAsaas.CODIGO, pedido.cobrancaId().toString(),
                    pedido.asaasCobrancaId(), null, hash, null);
            return fila.concluirSeAvisado(pedido.id(), pedido.consultoriaId(), pedido.asaasCobrancaId());
        });
        if (!Boolean.TRUE.equals(concluiu)) {
            reagendar(pedido);
        }
    }

    private String apiKeyDa(UUID consultoriaId) {
        return TenantContext.executarComo(consultoriaId, () -> leitura.execute(st -> subcontas.daConsultoria()
                .filter(s -> s.getApiKeyCifrada() != null)
                .map(s -> cifra.decifrar(consultoriaId, s.getApiKeyCifrada()))
                .orElse(null)));
    }

    private void reagendar(Pendente pedido) {
        fila.reagendar(pedido.id(), Math.min(60L << Math.min(pedido.tentativas(), 6), ESPERA_MAXIMA));
    }
}
