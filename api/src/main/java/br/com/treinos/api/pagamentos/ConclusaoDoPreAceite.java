package br.com.treinos.api.pagamentos;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/**
 * O pagamento confirmado que não é de cobrança de aluno e sim de um link pré-aceite. Mesma regra das conclusões da InfinitePay e do
 * Asaas, que chamam daqui depois da consulta ao provedor e com o aviso travado: valor, link e forma conferidos, qualquer dúvida
 * vai para a conferência, e nada é estornado. Travas: aviso, inscrição, cobrança pré-aceite.
 */
@Component
class ConclusaoDoPreAceite {

    private static final String RESUMO_CONFIRMADO =
            "Pagamento online do link de um interessado confirmado pelo provedor; a inscrição ficou como paga.";

    record Pagamento(String provedor, String transacao, String slug, Long valorCentavos, FormaDePagamento forma, LocalDate pagoEm,
                     Long valorLiquidoCentavos) {
    }

    /** {@code motivo} nulo = aplicado (agora ou antes, pela mesma transação: {@code mudou}); {@code cobrancaId} só depois do aceite. */
    record Desfecho(String motivo, UUID cobrancaId, boolean mudou) {

        static Desfecho conferir(String motivo) {
            return new Desfecho(motivo, null, false);
        }
    }

    private final CobrancaPreAceiteRepository cobrancas;
    private final InscricaoDoPagamento inscricao;
    private final Auditoria auditoria;

    ConclusaoDoPreAceite(CobrancaPreAceiteRepository cobrancas, InscricaoDoPagamento inscricao, Auditoria auditoria) {
        this.cobrancas = cobrancas;
        this.inscricao = inscricao;
        this.auditoria = auditoria;
    }

    /** Vazio = a referência não é de um link pré-aceite deste provedor nesta consultoria. */
    @Transactional(propagation = Propagation.MANDATORY)
    Optional<Desfecho> pagar(UUID referencia, Pagamento p) {
        UUID inscricaoId = cobrancas.inscricaoDe(referencia, p.provedor()).orElse(null);
        if (inscricaoId == null || !inscricao.travar(inscricaoId)) {
            return Optional.empty();
        }
        return cobrancas.buscarParaAlterar(referencia).map(c -> concluir(c, p));
    }

    private Desfecho concluir(CobrancaPreAceite c, Pagamento p) {
        if (c.getSituacao() == Situacao.PAGA) {
            return new Desfecho(p.transacao().equals(c.getTransacao()) ? null : "COBRANCA_JA_PAGA", c.getCobrancaAlunoId(), false);
        }
        if (c.getSituacao() != Situacao.ABERTA) {
            return Desfecho.conferir("COBRANCA_CANCELADA");
        }
        if (p.valorCentavos() == null || p.valorCentavos() != c.getValorCentavos()) {
            return Desfecho.conferir("VALOR_DIFERENTE");
        }
        boolean outroLink = ProvedorAsaas.CODIGO.equals(p.provedor()) ? !c.getReferenciaExterna().equals(p.transacao())
                : c.getSlug() != null && p.slug() != null && !c.getSlug().equals(p.slug());
        if (outroLink) {
            return Desfecho.conferir("LINK_DIFERENTE");
        }
        // A transação já pagou outro link (ux_inscricao_cobranca_transacao): nunca vale duas vezes.
        if (cobrancas.existsByProvedorAndTransacao(p.provedor(), p.transacao())) {
            return Desfecho.conferir("COBRANCA_JA_PAGA");
        }
        if (p.forma() == null) {
            return Desfecho.conferir("FORMA_DESCONHECIDA");
        }
        c.pagar(p.transacao(), p.forma(), p.pagoEm(), p.valorLiquidoCentavos());
        inscricao.pagaOnline(c.getInscricaoId(), c.getValorCentavos());
        cobrancas.flush();
        auditoria.registrarDoSistema(c.getConsultoriaId(), "PAGAMENTO_ONLINE_CONFIRMADO", "INSCRICAO", c.getInscricaoId(),
                RESUMO_CONFIRMADO);
        return new Desfecho(null, null, true);
    }

    /** O slug do link, para a consulta à InfinitePay. */
    Optional<String> slugDe(UUID referencia) {
        return cobrancas.slugDe(referencia);
    }

    /** Depois do aceite, o aviso do link é da primeira cobrança do aluno. */
    Optional<UUID> cobrancaDoAluno(UUID referencia) {
        return cobrancas.cobrancaDoAluno(referencia);
    }

    /** A cobrança que esta transação pagou (PAGA não muda mais: não precisa de trava). */
    Optional<CobrancaPreAceite> pagaPor(UUID referencia, String transacao) {
        return cobrancas.findByIdAndTransacaoAndSituacao(referencia, transacao, Situacao.PAGA);
    }
}
