package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.provedor.InfinitePay;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import br.com.treinos.api.pagamentos.provedor.ProvedorKiwify;

/**
 * "Onde cai cada recebimento": nos automáticos manda o provedor (o Pix do Overtraining Pay não é o Pix direto); na baixa
 * manual, a forma escolhida.
 */
public enum OrigemDoRecebimento {
    OVERTRAINING_PAY, INFINITEPAY, KIWIFY, PIX_DIRETO, DINHEIRO, TRANSFERENCIA, OUTRO;

    /** O provedor gravado na cobrança; nulo na baixa manual, que se distingue pela forma. */
    String provedor() {
        return switch (this) {
            case OVERTRAINING_PAY -> ProvedorAsaas.CODIGO;
            case INFINITEPAY -> InfinitePay.CODIGO;
            case KIWIFY -> ProvedorKiwify.CODIGO;
            default -> CobrancaAluno.MANUAL;
        };
    }

    /** A forma que distingue a baixa manual; nula nos automáticos. */
    FormaDePagamento forma() {
        return CobrancaAluno.MANUAL.equals(provedor()) ? FormaDePagamento.valueOf(name()) : null;
    }

    static OrigemDoRecebimento de(String provedor, FormaDePagamento forma) {
        for (OrigemDoRecebimento o : values()) {
            if (o.provedor().equals(provedor) && (o.forma() == null || o.forma() == forma)) {
                return o;
            }
        }
        return OUTRO;
    }
}
