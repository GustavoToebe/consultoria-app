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
        // 1 milhão de entrada = 0,10 USD e 1 milhão de saída = 0,50 USD: 0,60 / 0,25 = 2,4, que sobe para 3
        var uso = new UsoDoProvedor(1_000_000, 1_000_000, 0, 0);
        assertThat(CustoDoAgente.creditos(uso, props("0.25"))).isEqualTo(3);
    }

    @Test
    void usoSomaTodasAsParcelas() {
        var a = new UsoDoProvedor(1, 2, 3, 4);
        var b = new UsoDoProvedor(10, 20, 30, 40);
        assertThat(a.mais(b)).isEqualTo(new UsoDoProvedor(11, 22, 33, 44));
    }
}
