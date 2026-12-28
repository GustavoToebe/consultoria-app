package br.com.treinos.api.execucao;

import br.com.treinos.api.execucao.dto.ExecucaoDtos.CargaExtra;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ComponenteDeCarga;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Carga extra (V168, {@code docs/planos/registro-e-acompanhamento-21-12.md}, passo 1). Espelho de
 * {@code somaDaCargaExtra} em {@code app/src/dominio/unidadeDeCarga.ts}: a carga em kg vale {@code base + adicional}, cada um
 * na unidade em que o aluno o digitou ({@code kg} com até 2 casas, {@code lb} com até 1), somados sem arredondamento
 * intermediário e arredondados UMA vez ao fim, em 2 casas, meio para cima. Funções puras, sem acesso a banco.
 */
public final class RegrasDeCargaExtra {

    /** Definição legal da libra (nada de 0,4536). */
    public static final BigDecimal KG_POR_LIBRA = new BigDecimal("0.45359237");
    /** Teto da carga de qualquer série ({@code SincronizacaoService.CARGA_MAXIMA} e o CHECK do banco). */
    public static final BigDecimal CARGA_MAXIMA = new BigDecimal("2000");

    private RegrasDeCargaExtra() {
    }

    /** Unidade conhecida, valor maior que zero e precisão da unidade (kg 2 casas, lb 1). */
    public static boolean componenteValido(ComponenteDeCarga c) {
        if (c == null || c.valor() == null || c.unidade() == null || c.valor().signum() <= 0) {
            return false;
        }
        return switch (c.unidade()) {
            case "kg" -> c.valor().stripTrailingZeros().scale() <= 2;
            case "lb" -> c.valor().stripTrailingZeros().scale() <= 1;
            default -> false;
        };
    }

    private static BigDecimal emKg(ComponenteDeCarga c) {
        return "lb".equals(c.unidade()) ? c.valor().multiply(KG_POR_LIBRA) : c.valor();
    }

    /** Os dois componentes valem, as anilhas (se informadas) formam o adicional e a soma cabe em 2000 kg. */
    public static boolean valida(CargaExtra extra) {
        return extra != null && componenteValido(extra.base()) && componenteValido(extra.adicional())
                && anilhasConferem(extra) && soma(extra).compareTo(CARGA_MAXIMA) <= 0;
    }

    private static boolean anilhasConferem(CargaExtra extra) {
        var anilhas = extra.anilhas();
        return anilhas == null || ("kg".equals(extra.adicional().unidade()) && !anilhas.isEmpty()
                && anilhas.size() <= RegrasDeMontagem.ANILHAS_POR_SUPORTE_MAXIMO
                && anilhas.stream().allMatch(a -> a != null && RegrasDeMontagem.anilhaValida(a))
                && RegrasDeMontagem.soma(anilhas.stream()).compareTo(extra.adicional().valor()) == 0);
    }

    /** {@code base + adicional} em kg, 2 casas, meio para cima; só chamar com composição que {@link #componenteValido}. */
    public static BigDecimal soma(CargaExtra extra) {
        return emKg(extra.base()).add(emKg(extra.adicional())).setScale(2, RoundingMode.HALF_UP);
    }

    /** A carga gravada confere com a composição (comparação numérica, sem depender da escala). */
    public static boolean cargaConfere(BigDecimal carga, CargaExtra extra) {
        return carga != null && carga.compareTo(soma(extra)) == 0;
    }
}
