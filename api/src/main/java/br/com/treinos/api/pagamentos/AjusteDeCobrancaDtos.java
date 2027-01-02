package br.com.treinos.api.pagamentos;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Mudar vencimento e dar desconto (item 5 da inadimplência). O corpo do desconto traz o desconto, nunca o valor final: a conta é
 * sempre do servidor. {@code motivo} é texto do treinador: nunca em log, auditoria, aluno nem provedor.
 */
public final class AjusteDeCobrancaDtos {

    private AjusteDeCobrancaDtos() {
    }

    /**
     * O que dá para ajustar agora, por ação. {@code permitido}/{@code motivo}: mudar o vencimento
     * ({@link AjusteDeCobrancaService#motivoSemAjuste}); {@code descontoPermitido}/{@code descontoMotivo}: dar desconto, com os
     * mesmos motivos e mais a parcela de contrato fechado e a de acordo ({@link AjusteDeCobrancaService#motivoSemDesconto}).
     * {@code parcialPermitido}/{@code parcialMotivo}: registrar pagamento parcial ({@link PagamentoParcialService#motivoSemParcial}).
     * Os motivos são nulos quando pode.
     */
    public record Ajuste(boolean permitido, String motivo, boolean descontoPermitido, String descontoMotivo,
                         boolean parcialPermitido, String parcialMotivo) { }

    public record NovoVencimentoRequest(@NotNull LocalDate vencimento, @Size(max = 300) String motivo, @NotNull Long versao) {

        @Override
        public String toString() {
            return "NovoVencimentoRequest";
        }
    }

    /** Exatamente um de {@code valorCentavos} (o desconto) ou {@code percentual} (0,01 a 100, até 2 casas). */
    public record DescontoRequest(Long valorCentavos, BigDecimal percentual, @Size(max = 300) String motivo,
                                  @NotNull Long versao) {

        @Override
        public String toString() {
            return "DescontoRequest";
        }
    }

    public record PreviaDoDescontoRequest(Long valorCentavos, BigDecimal percentual) { }

    public record PreviaDoDesconto(long valorAtualCentavos, long descontoCentavos, long valorFinalCentavos) { }
}
