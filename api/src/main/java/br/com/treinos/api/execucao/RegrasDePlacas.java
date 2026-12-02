package br.com.treinos.api.execucao;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Registro em placas (V131, {@code docs/planos/placas-no-aluno.md}). Espelho de {@code app/src/dominio/cargaEmPlacas.ts}: a
 * carga em kg vale {@code placas × peso da placa}; placas inteiras de 1 a 50, peso de 0,5 a 50 kg com até 2 casas e o produto
 * dentro do teto de 2000 kg da carga (50 × 50 daria 2500). Funções puras, sem acesso a banco.
 */
public final class RegrasDePlacas {

    public static final int PLACAS_MIN = 1;
    public static final int PLACAS_MAX = 50;
    public static final BigDecimal PESO_MIN = new BigDecimal("0.5");
    public static final BigDecimal PESO_MAX = new BigDecimal("50");
    /** Teto da carga de qualquer série ({@code SincronizacaoService.CARGA_MAXIMA} e o CHECK do banco). */
    public static final BigDecimal CARGA_MAXIMA = new BigDecimal("2000");

    private RegrasDePlacas() {
    }

    /** De 0,5 a 50 kg e até 2 casas decimais (zeros à direita não contam: "7.500" vale). */
    public static boolean pesoValido(BigDecimal peso) {
        return peso != null && peso.compareTo(PESO_MIN) >= 0 && peso.compareTo(PESO_MAX) <= 0
                && peso.stripTrailingZeros().scale() <= 2;
    }

    /** Inteiro de 1 a 50, com peso válido e a carga {@code placas × peso} dentro de 2000 kg. */
    public static boolean placasValidas(Integer placas, BigDecimal peso) {
        return placas != null && placas >= PLACAS_MIN && placas <= PLACAS_MAX && pesoValido(peso)
                && carga(placas, peso).compareTo(CARGA_MAXIMA) <= 0;
    }

    /** {@code placas × peso} em 2 casas (o que vai para {@code carga}). */
    public static BigDecimal carga(int placas, BigDecimal peso) {
        return peso.multiply(BigDecimal.valueOf(placas)).setScale(2, RoundingMode.HALF_UP);
    }

    /** A carga gravada confere com as placas e o peso (comparação numérica, sem depender da escala). */
    public static boolean cargaConfere(BigDecimal carga, int placas, BigDecimal peso) {
        return carga != null && carga.compareTo(carga(placas, peso)) == 0;
    }
}
