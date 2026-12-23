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

    /** A mensagem que passou pelo modelo de plano: cada uso no preço do modelo que rodou, somados antes de arredondar. */
    public static long creditos(UsoDoProvedor conversa, UsoDoProvedor plano, AgenteProperties p) {
        return emCreditos(usd(conversa, p.getPrecoEntradaUsdPorMilhao(), p.getPrecoSaidaUsdPorMilhao(), p.getPrecoCacheLeituraUsdPorMilhao(),
                p.getPrecoCacheEscritaUsdPorMilhao()).add(usd(plano, p.getPrecoPlanoEntradaUsdPorMilhao(), p.getPrecoPlanoSaidaUsdPorMilhao(),
                p.getPrecoPlanoCacheLeituraUsdPorMilhao(), p.getPrecoPlanoCacheEscritaUsdPorMilhao())), p.getCustoBaseCreditoUsd());
    }

    /** A mesma conta com os preços (US$ por milhão) de outro modelo: a leitura com IA tem o dela. */
    public static long creditos(UsoDoProvedor uso, BigDecimal entrada, BigDecimal saida, BigDecimal cacheLido,
                                BigDecimal cacheGravado, BigDecimal base) {
        return emCreditos(usd(uso, entrada, saida, cacheLido, cacheGravado), base);
    }

    private static BigDecimal usd(UsoDoProvedor uso, BigDecimal entrada, BigDecimal saida, BigDecimal cacheLido, BigDecimal cacheGravado) {
        return BigDecimal.valueOf(uso.entrada()).multiply(entrada)
                .add(BigDecimal.valueOf(uso.saida()).multiply(saida))
                .add(BigDecimal.valueOf(uso.cacheLido()).multiply(cacheLido))
                .add(BigDecimal.valueOf(uso.cacheGravado()).multiply(cacheGravado))
                .divide(MILHAO, 10, RoundingMode.HALF_UP);
    }

    private static long emCreditos(BigDecimal usd, BigDecimal base) {
        if (base == null || base.signum() <= 0) {
            return 1;
        }
        return Math.max(1, usd.divide(base, 0, RoundingMode.CEILING).longValueExact());
    }
}
