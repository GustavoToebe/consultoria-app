package br.com.treinos.api.agente;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class CustoDoAgenteTest {

    private static AgenteProperties props(String base) {
        AgenteProperties p = new AgenteProperties();
        p.setPrecoEntradaUsdPorMilhao(new BigDecimal("0.10"));
        p.setPrecoSaidaUsdPorMilhao(new BigDecimal("0.50"));
        p.setPrecoCacheLeituraUsdPorMilhao(new BigDecimal("0.01"));
        p.setPrecoCacheEscritaUsdPorMilhao(new BigDecimal("0.125"));
        p.setCustoBaseCreditoUsd(new BigDecimal(base));
        return p;
    }

    @Test
    void usoPequenoCustaUmCredito() {
        assertThat(CustoDoAgente.creditos(new UsoDoProvedor(100, 10, 0, 0), props("0.001"))).isEqualTo(1);
        assertThat(CustoDoAgente.creditos(UsoDoProvedor.ZERO, props("0.001"))).isEqualTo(1);
    }

    @Test
    void usoGrandeArredondaParaCima() {
        // 100 mil de entrada = 0,01 USD e 1 milhão de saída = 0,50 USD: 0,51 / 0,25 = 2,04, que sobe para 3
        var uso = new UsoDoProvedor(100_000, 1_000_000, 0, 0);
        assertThat(CustoDoAgente.creditos(uso, props("0.25"))).isEqualTo(3);
    }

    @Test
    void oUsoNoModeloDePlanoEhCobradoNoPrecoDele() {
        AgenteProperties p = props("0.001");
        var uso = new UsoDoProvedor(1000, 200, 0, 0);
        // 0,0002 USD na conversa + 0,004 no plano (2 e 10 por milhão) = 4,2 créditos, um arredondamento só
        var soma = CustoDoAgente.usd(uso, false, p).add(CustoDoAgente.usd(uso, true, p));
        assertThat(CustoDoAgente.creditos(soma, p)).isEqualTo(5);
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(0, 0, 1_000_000, 1_000_000), true, p)).isEqualByComparingTo("2.60");
    }

    @Test
    void haikuAcimaDeCemMilTokensDePromptCustaCincoVezesMais() {
        AgenteProperties p = props("0.001");
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(100_000, 0, 0, 0), false, p)).isEqualByComparingTo("0.01");
        // o que veio do cache também conta no tamanho do prompt
        assertThat(CustoDoAgente.usd(new UsoDoProvedor(1, 1000, 60_000, 40_000), false, p)).isEqualByComparingTo("0.0305005");
    }

    @Test
    void aMensagemParaQuandoOGastoChegaAoReservado() {
        AgenteProperties p = props("0.001");
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.0002"), 1, p)).isFalse();
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.001"), 1, p)).isTrue();
        assertThat(CustoDoAgente.atingiu(new BigDecimal("0.19"), 200, p)).isFalse();
    }

    @Test
    void usoSomaTodasAsParcelas() {
        var a = new UsoDoProvedor(1, 2, 3, 4);
        var b = new UsoDoProvedor(10, 20, 30, 40);
        assertThat(a.mais(b)).isEqualTo(new UsoDoProvedor(11, 22, 33, 44));
    }
}
