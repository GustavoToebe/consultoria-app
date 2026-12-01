package br.com.treinos.api.pagamentos;

import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** A conta pura do desconto: HALF_UP em centavos sobre o valor atual e os limites. */
class AjusteDeCobrancaContaTest {

    @Test
    void percentualArredondaHalfUpEmCentavos() {
        // 999 × 12,5% = 124,875 → 125.
        var conta = AjusteDeCobrancaService.conta(999, null, new BigDecimal("12.5"));
        assertThat(conta.descontoCentavos()).isEqualTo(125);
        assertThat(conta.valorFinalCentavos()).isEqualTo(874);
        // 999 × 0,05% = 0,4995 → 0: desconto zero é recusado.
        assertThatThrownBy(() -> AjusteDeCobrancaService.conta(999, null, new BigDecimal("0.05")))
                .isInstanceOf(ValidacaoException.class);
    }

    @Test
    void valorFinalMinimoDeUmCentavo() {
        assertThat(AjusteDeCobrancaService.conta(1_000, 999L, null).valorFinalCentavos()).isEqualTo(1);
        assertThatThrownBy(() -> AjusteDeCobrancaService.conta(1_000, 1_000L, null)).isInstanceOf(ValidacaoException.class);
        assertThatThrownBy(() -> AjusteDeCobrancaService.conta(1_000, -1L, null)).isInstanceOf(ValidacaoException.class);
        assertThat(AjusteDeCobrancaService.conta(1_000, null, new BigDecimal("99.90")).valorFinalCentavos()).isEqualTo(1);
    }
}
