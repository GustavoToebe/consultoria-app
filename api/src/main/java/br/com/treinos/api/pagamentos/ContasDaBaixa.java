package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * A conta em que um pagamento entra, gravada na baixa. A escolhida pelo treinador é conferida (404 de outra consultoria, 409
 * arquivada); sem escolha vale a padrão da forma e, sem padrão, fica "Sem conta": a baixa do provedor nunca falha por isso.
 * Trava a conta depois de aluno, contratação e cobrança.
 */
@Component
class ContasDaBaixa {

    private final ContaFinanceiraRepository contas;
    private final ContaPadraoRepository padroes;

    ContasDaBaixa(ContaFinanceiraRepository contas, ContaPadraoRepository padroes) {
        this.contas = contas;
        this.padroes = padroes;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    UUID resolver(UUID escolhida, String provedor, FormaDePagamento forma) {
        if (escolhida != null) {
            return usar(escolhida, null);
        }
        return padroes.findByOrigem(OrigemDoRecebimento.de(provedor, forma))
                .flatMap(p -> contas.travarParaUso(p.getContaId()))
                .filter(k -> !k.arquivada())
                .map(ContaFinanceira::getId)
                .orElse(null);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    boolean arquivada(UUID id) {
        return id != null && contas.findById(id).map(ContaFinanceira::arquivada).orElse(false);
    }

    /** A conta que o treinador escolheu para um registro; a arquivada só passa se já era a do registro ({@code atual}). */
    @Transactional(propagation = Propagation.MANDATORY)
    UUID usar(UUID escolhida, UUID atual) {
        if (escolhida == null) {
            return null;
        }
        ContaFinanceira conta = contas.travarParaUso(escolhida)
                .orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
        if (conta.arquivada() && !escolhida.equals(atual)) {
            throw new ConflictException("Esta conta está arquivada. Escolha outra.", "CONTA_ARQUIVADA");
        }
        return conta.getId();
    }
}
