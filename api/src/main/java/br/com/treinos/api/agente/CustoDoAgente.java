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
        BigDecimal usd = BigDecimal.valueOf(uso.entrada()).multiply(p.getPrecoEntradaUsdPorMilhao())
                .add(BigDecimal.valueOf(uso.saida()).multiply(p.getPrecoSaidaUsdPorMilhao()))
                .add(BigDecimal.valueOf(uso.cacheLido()).multiply(p.getPrecoCacheLeituraUsdPorMilhao()))
                .add(BigDecimal.valueOf(uso.cacheGravado()).multiply(p.getPrecoCacheEscritaUsdPorMilhao()))
                .divide(MILHAO, 10, RoundingMode.HALF_UP);
        BigDecimal base = p.getCustoBaseCreditoUsd();
        if (base == null || base.signum() <= 0) {
            return 1;
        }
        return Math.max(1, usd.divide(base, 0, RoundingMode.CEILING).longValueExact());
    }
}
