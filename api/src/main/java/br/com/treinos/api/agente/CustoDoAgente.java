package br.com.treinos.api.agente;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Custo real da mensagem (contadores do provedor × preços da configuração) convertido em créditos inteiros, no mínimo 1. */
public final class CustoDoAgente {

    private static final BigDecimal MILHAO = new BigDecimal("1000000");

    private CustoDoAgente() {
    }

    /** {@code max(1, ceil(custoUsd / custoBaseCreditoUsd))}. */
    public static long creditos(UsoDoProvedor uso, AgenteProperties p) {
        return creditos(uso, p.getPrecoEntradaUsdPorMilhao(), p.getPrecoSaidaUsdPorMilhao(), p.getPrecoCacheLeituraUsdPorMilhao(),
                p.getPrecoCacheEscritaUsdPorMilhao(), p.getCustoBaseCreditoUsd());
    }

    /** A mesma conta com os preços (US$ por milhão) de outro modelo: a leitura com IA tem o dela. */
    public static long creditos(UsoDoProvedor uso, BigDecimal entrada, BigDecimal saida, BigDecimal cacheLido,
                                BigDecimal cacheGravado, BigDecimal base) {
        BigDecimal usd = BigDecimal.valueOf(uso.entrada()).multiply(entrada)
                .add(BigDecimal.valueOf(uso.saida()).multiply(saida))
                .add(BigDecimal.valueOf(uso.cacheLido()).multiply(cacheLido))
                .add(BigDecimal.valueOf(uso.cacheGravado()).multiply(cacheGravado))
                .divide(MILHAO, 10, RoundingMode.HALF_UP);
        if (base == null || base.signum() <= 0) {
            return 1;
        }
        return Math.max(1, usd.divide(base, 0, RoundingMode.CEILING).longValueExact());
    }
}
