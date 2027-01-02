package br.com.treinos.api.conversas;

import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conversas.ConversasDtos.HistoricoResponse;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDoHistorico;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * O pedido das conversas antigas (coexistência): contatos e depois histórico, uma vez cada por conexão e só em até 24 horas. O
 * estado é gravado antes e depois de cada chamada e pedido sem resposta certa nunca se repete sozinho. O que chega é aplicado pelo
 * {@link AplicadorDeHistorico}.
 */
@Service
public class SincronizacaoDasConversas {

    private static final Logger LOG = LoggerFactory.getLogger(SincronizacaoDasConversas.class);
    static final Duration PRAZO = Duration.ofHours(24);
    private static final int SEGUNDOS_SEM_CONCLUIR = 120;

    private record Pedido(String token, String phoneNumberId) {
        @Override
        public String toString() {
            return "Pedido[...]";
        }
    }

    private final FilaDasConversas fila;
    private final ConexaoDeConversasRepository conexoes;
    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final CifraDasConversas cifra;
    private final MetaCliente meta;
    private final JsonMapper json;
    private final TransactionTemplate transacao;

    SincronizacaoDasConversas(FilaDasConversas fila, ConexaoDeConversasRepository conexoes, ConsultoriaRepository consultorias,
                              ContaLocalRepositorio contas, CifraDasConversas cifra, MetaCliente meta, JsonMapper json,
                              PlatformTransactionManager transacoes) {
        this.fila = fila;
        this.conexoes = conexoes;
        this.consultorias = consultorias;
        this.contas = contas;
        this.cifra = cifra;
        this.meta = meta;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Na transação que conecta: só grava o pedido; quem chama a Meta é o job. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    void aoConectar(ConversasConectadas e) {
        if (e.coexistencia()) {
            fila.novaSincronizacao(e.consultoriaId(), e.phoneNumberId(), Instant.now());
        } else {
            fila.esquecerSincronizacaoDeOutroNumero(e.consultoriaId(), e.phoneNumberId());
        }
    }

    @Transactional(readOnly = true)
    public HistoricoResponse estado() {
        ConexaoDeConversas conexao = conexoes.findFirstBy().orElse(null);
        FilaDasConversas.Sincronizacao s = conexao == null ? null : fila.sincronizacao(TenantContext.get())
                .filter(x -> x.phoneNumberId().equals(conexao.getPhoneNumberId())).orElse(null);
        if (s == null) {
            return new HistoricoResponse(SituacaoDoHistorico.NENHUMA, 0, 0, 0, 0);
        }
        return new HistoricoResponse("PENDENTE".equals(s.situacao()) ? SituacaoDoHistorico.PEDIDA
                : SituacaoDoHistorico.valueOf(s.situacao()), s.progresso(), s.fase(), s.contatos(), s.conversas());
    }

    /** Pedir à mão: só o que nunca foi pedido (ou falhou), dentro das 24 horas da conexão. */
    @Transactional
    public HistoricoResponse pedir() {
        UUID consultoria = TenantContext.get();
        consultorias.travar(consultoria);
        ConexaoDeConversas conexao = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken)
                .orElseThrow(ConversasException::desconectado);
        if (conexao.getConectadaEm().plus(PRAZO).isBefore(Instant.now())) {
            throw ConversasException.prazoDoHistorico();
        }
        boolean jaPedido = fila.sincronizacao(consultoria).filter(x -> x.phoneNumberId().equals(conexao.getPhoneNumberId())
                && !"FALHOU".equals(x.situacao())).isPresent();
        if (!jaPedido) {
            fila.novaSincronizacao(consultoria, conexao.getPhoneNumberId(), conexao.getConectadaEm());
        }
        return estado();
    }

    /** Chamado pela rodada do job, só com a chave ligada. */
    void pedirPendentes() {
        for (UUID consultoria : fila.sincronizacoesPendentes(true, SEGUNDOS_SEM_CONCLUIR)) {
            fila.concluirPedido(consultoria, "FALHOU"); // o processo caiu no meio: não se repete
        }
        for (UUID consultoria : fila.sincronizacoesPendentes(false, 0)) {
            try {
                if (fila.iniciarSincronizacao(consultoria)) {
                    pedirNaMeta(consultoria);
                }
            } catch (RuntimeException e) {
                LOG.warn("Pedido das conversas antigas falhou ({}).", e.getClass().getSimpleName());
            }
        }
    }

    private void pedirNaMeta(UUID consultoria) {
        Pedido p = naConsultoria(consultoria, () -> preparar(consultoria));
        if (p == null) {
            fila.concluirPedido(consultoria, "FALHOU");
            return;
        }
        // Os contatos só dão nome: sem eles o histórico vem do mesmo jeito.
        chamar(p, "smb_app_state_sync");
        fila.marcarHistoricoPedido(consultoria);
        fila.concluirPedido(consultoria, chamar(p, "history") ? "PEDIDA" : "FALHOU");
    }

    private Pedido preparar(UUID consultoria) {
        FilaDasConversas.Sincronizacao s = fila.sincronizacao(consultoria).orElse(null);
        ConexaoDeConversas conexao = conexoes.findFirstBy().filter(ConexaoDeConversas::temToken).orElse(null);
        if (s == null || conexao == null || !conexao.getPhoneNumberId().equals(s.phoneNumberId()) || contas.suspensa(consultoria)
                || s.conectadaEm().plus(PRAZO).isBefore(Instant.now())) {
            return null;
        }
        String token = cifra.decifrar(consultoria, conexao.getTokenCifrado());
        return token == null ? null : new Pedido(token, conexao.getPhoneNumberId());
    }

    private boolean chamar(Pedido p, String tipo) {
        try {
            meta.graph(p.token(), "/" + p.phoneNumberId() + "/smb_app_data",
                    json.writeValueAsString(Map.of("messaging_product", "whatsapp", "sync_type", tipo)));
            return true;
        } catch (MetaCliente.FalhaNaMeta e) {
            LOG.warn("Meta recusou o pedido {} ({}).", tipo, e.codigo());
            return false;
        }
    }

    private <T> T naConsultoria(UUID consultoriaId, Supplier<T> acao) {
        return TenantContext.executarComo(consultoriaId, () -> transacao.execute(s -> acao.get()));
    }
}
