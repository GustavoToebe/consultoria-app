package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Macro;
import br.com.treinos.api.biblioteca.Alimento;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** A conta da equivalência é do servidor: regra de três por 100 g, 1 casa na quantidade e valores refeitos nela. */
class EquivalenciaNutricionalTest {

    private static Alimento alimento(String base, String unidade, String kcal, String prot, String carb, String gord, String gramasPorUn) {
        Alimento a = mock(Alimento.class);
        when(a.getBaseQuantidade()).thenReturn(new BigDecimal(base));
        when(a.getBaseUnidade()).thenReturn(unidade);
        when(a.getKcal()).thenReturn(kcal == null ? null : new BigDecimal(kcal));
        when(a.getProteina()).thenReturn(prot == null ? null : new BigDecimal(prot));
        when(a.getCarboidrato()).thenReturn(carb == null ? null : new BigDecimal(carb));
        when(a.getGordura()).thenReturn(gord == null ? null : new BigDecimal(gord));
        when(a.getGramasPorUnidade()).thenReturn(gramasPorUn == null ? null : new BigDecimal(gramasPorUn));
        return a;
    }

    private final Alimento arroz = alimento("100", "g", "130", "2.5", "28", "0.3", null);
    private final Alimento batata = alimento("100", "g", "77", "2", "17", "0.1", null);

    @Test
    void arroz150gParaBatataPeloCarboidratoSegueARegraDeTres() {
        var origem = EquivalenciaNutricional.valores(arroz, new BigDecimal("150"), "g");
        assertThat(origem.carboidrato()).isEqualByComparingTo("42.000");
        var e = EquivalenciaNutricional.equivalente(origem.carboidrato(), Macro.CARBOIDRATO, batata);
        // 42 g de carboidrato / 17 por 100 g = 247,058... g, com 1 casa
        assertThat(e.quantidade()).isEqualByComparingTo("247.1");
        assertThat(e.unidade()).isEqualTo("g");
        // os valores são refeitos na quantidade arredondada, não no valor exato
        assertThat(e.valores().carboidrato()).isEqualByComparingTo("42.007");
        assertThat(e.valores().kcal()).isEqualByComparingTo("190.267");
    }

    @Test
    void unidadeConvertePorGramasPorUnidadeESemIssoNaoConverte() {
        Alimento ovo = alimento("100", "g", "143", "13", "0.7", "9.5", "50");
        assertThat(EquivalenciaNutricional.valores(ovo, new BigDecimal("2"), "un").proteina()).isEqualByComparingTo("13.000");
        assertThatThrownBy(() -> EquivalenciaNutricional.valores(arroz, new BigDecimal("2"), "un"))
                .isInstanceOf(ErroDaFerramenta.class);
    }

    @Test
    void nutrienteAusenteNoDestinoRecusaEmVezDeZero() {
        Alimento semMacro = alimento("100", "g", "50", null, null, null, null);
        assertThatThrownBy(() -> EquivalenciaNutricional.equivalente(new BigDecimal("10"), Macro.PROTEINA, semMacro))
                .isInstanceOf(ErroDaFerramenta.class).hasMessageContaining("não tem este nutriente");
        var v = EquivalenciaNutricional.valores(semMacro, new BigDecimal("200"), "g");
        assertThat(v.proteina()).isNull();
        assertThat(v.kcal()).isEqualByComparingTo("100.000");
    }

    @Test
    void nomeDoNutrienteInvalidoEErroDaFerramenta() {
        assertThat(EquivalenciaNutricional.macro("Proteína")).isEqualTo(Macro.PROTEINA);
        assertThatThrownBy(() -> EquivalenciaNutricional.macro("sodio")).isInstanceOf(ErroDaFerramenta.class);
    }
}
