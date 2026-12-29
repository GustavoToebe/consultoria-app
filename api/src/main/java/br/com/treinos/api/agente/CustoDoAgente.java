package br.com.treinos.api.agente;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Custo real da mensagem (contadores do provedor × preço do modelo) convertido em créditos inteiros, no mínimo 1. */
public final class CustoDoAgente {

    private static final BigDecimal FATOR_DO_PROMPT_LONGO = BigDecimal.valueOf(5);
    private static final BigDecimal MILHAO = new BigDecimal("1000000");

    private CustoDoAgente() {
    }

    /** O que roda no modelo padrão (Haiku): {@code max(1, ceil(custoUsd / custoBaseCreditoUsd))}. */
    public static long creditos(UsoDoProvedor uso, AgenteProperties p) {
        return creditos(usd(uso, ModeloDoOver.HAIKU), p);
    }

    /** O custo de UMA chamada, no preço do modelo que rodou ({@link ModeloDoOver}). */
    public static BigDecimal usd(UsoDoProvedor uso, ModeloDoOver modelo) {
        BigDecimal valor = usd(uso, modelo.entrada(), modelo.saida(), modelo.cacheLido(), modelo.cacheGravado());
        boolean longo = uso.entrada() + uso.cacheLido() + uso.cacheGravado() > modelo.promptLongo();
        return longo ? valor.multiply(FATOR_DO_PROMPT_LONGO) : valor;
    }

    /** Créditos do que se gastou na mensagem, somado chamada a chamada: um arredondamento só. */
    public static long creditos(BigDecimal usd, AgenteProperties p) {
        return emCreditos(usd, p.getCustoBaseCreditoUsd());
    }

    /** O gasto já consumiu os créditos reservados: não há nova chamada ao provedor. */
    public static boolean atingiu(BigDecimal usd, long creditos, AgenteProperties p) {
        BigDecimal base = p.getCustoBaseCreditoUsd();
        return base != null && base.signum() > 0 && usd.compareTo(base.multiply(BigDecimal.valueOf(creditos))) >= 0;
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
