package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.AnilhaNoSuporte;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.CargaExtra;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ComponenteDeCarga;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/** Os mesmos casos de {@code app/src/dominio/cargaExtra.test.ts}: o servidor tem de concordar com o app. */
class RegrasDeCargaExtraTest {

    private static CargaExtra c(String bv, String bu, String av, String au) {
        return new CargaExtra(new ComponenteDeCarga(new BigDecimal(bv), bu), new ComponenteDeCarga(new BigDecimal(av), au));
    }

    private static void soma(CargaExtra extra, String esperado) {
        if (esperado == null) {
            assertThat(RegrasDeCargaExtra.valida(extra)).isFalse();
            return;
        }
        assertThat(RegrasDeCargaExtra.valida(extra)).isTrue();
        assertThat(RegrasDeCargaExtra.soma(extra)).isEqualByComparingTo(esperado);
    }

    @Test
    void somaEmKgComUmaUnicaConversaoEArredondamento() {
        soma(c("230", "lb", "2.5", "kg"), "106.83");
        soma(c("100", "kg", "1.25", "kg"), "101.25");
        soma(c("45", "lb", "45", "lb"), "40.82");
        soma(c("0.5", "lb", "0.5", "kg"), "0.73");
        soma(c("1999", "kg", "1", "kg"), "2000");
    }

    @Test
    void recusaOQueNaoVale() {
        soma(c("1999.5", "kg", "1", "kg"), null); // passa de 2000
        soma(c("0", "kg", "2.5", "kg"), null);
        soma(c("100", "kg", "0", "kg"), null);
        soma(c("-5", "kg", "2.5", "kg"), null);
        soma(c("100.005", "kg", "2.5", "kg"), null); // 3 casas em kg
        soma(c("230.25", "lb", "2.5", "kg"), null); // 2 casas em lb
        soma(c("100", "oz", "2.5", "kg"), null);
        assertThat(RegrasDeCargaExtra.valida(null)).isFalse();
        assertThat(RegrasDeCargaExtra.valida(new CargaExtra(null, null))).isFalse();
    }

    @Test
    void zerosADireitaNaoContamNaPrecisao() {
        soma(c("230.0", "lb", "2.50", "kg"), "106.83");
    }

    @Test
    void anilhasTemDeFormarOAdicionalEmKg() {
        var base = new ComponenteDeCarga(new BigDecimal("100"), "kg");
        var adicional = new ComponenteDeCarga(new BigDecimal("2.5"), "kg");
        var duas = java.util.List.of(new AnilhaNoSuporte(new BigDecimal("1.25"), 2));
        assertThat(RegrasDeCargaExtra.valida(new CargaExtra(base, adicional, duas))).isTrue();
        soma(new CargaExtra(base, adicional, duas), "102.5");
        assertThat(RegrasDeCargaExtra.valida(new CargaExtra(base, adicional,
                java.util.List.of(new AnilhaNoSuporte(new BigDecimal("1.25"), 1))))).isFalse();
        assertThat(RegrasDeCargaExtra.valida(new CargaExtra(base, new ComponenteDeCarga(new BigDecimal("2.5"), "lb"), duas))).isFalse();
        assertThat(RegrasDeCargaExtra.valida(new CargaExtra(base, adicional, java.util.List.of()))).isFalse();
    }

    @Test
    void cargaConfereComparaNumericamente() {
        CargaExtra extra = c("100", "kg", "1.25", "kg");
        assertThat(RegrasDeCargaExtra.cargaConfere(new BigDecimal("101.250"), extra)).isTrue();
        assertThat(RegrasDeCargaExtra.cargaConfere(new BigDecimal("101.2"), extra)).isFalse();
        assertThat(RegrasDeCargaExtra.cargaConfere(null, extra)).isFalse();
    }
}
