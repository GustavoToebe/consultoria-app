package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.biblioteca.Alimento;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Regra de três da dieta, pura e sem IA: o modelo escolhe os alimentos e o servidor faz a conta (nunca o modelo). Espelha
 * {@code dominio/dieta.ts} ({@code quantidadeNaBase} e {@code recalcularItem}): mesma unidade vale igual; "un" e "g" convertem pelos
 * gramas por unidade; o resto não converte e o valor fica ausente ("—"), nunca zero.
 */
public final class EquivalenciaNutricional {

    public enum Macro { KCAL, PROTEINA, CARBOIDRATO, GORDURA }

    /** Valores do item; qualquer um pode ser {@code null} (sem dado). */
    public record Valores(BigDecimal kcal, BigDecimal proteina, BigDecimal carboidrato, BigDecimal gordura, BigDecimal fibra) {
        public BigDecimal de(Macro m) {
            return switch (m) {
                case KCAL -> kcal;
                case PROTEINA -> proteina;
                case CARBOIDRATO -> carboidrato;
                case GORDURA -> gordura;
            };
        }
    }

    /** Quantidade na unidade-base do alimento de destino e os valores do item nessa quantidade. */
    public record Equivalente(BigDecimal quantidade, String unidade, Valores valores) {
    }

    private EquivalenciaNutricional() {
    }

    public static Macro macro(String nome) {
        if (nome == null) throw new ErroDaFerramenta("Informe o nutriente de referência.");
        return switch (nome.strip().toLowerCase(java.util.Locale.ROOT)) {
            case "kcal", "calorias" -> Macro.KCAL;
            case "proteina", "proteína" -> Macro.PROTEINA;
            case "carboidrato", "carboidratos" -> Macro.CARBOIDRATO;
            case "gordura", "gorduras" -> Macro.GORDURA;
            default -> throw new ErroDaFerramenta("Nutriente de referência inválido (use kcal, proteina, carboidrato ou gordura).");
        };
    }

    public static BigDecimal valorDoAlimento(Alimento a, Macro m) {
        return switch (m) {
            case KCAL -> a.getKcal();
            case PROTEINA -> a.getProteina();
            case CARBOIDRATO -> a.getCarboidrato();
            case GORDURA -> a.getGordura();
        };
    }

    /** Quantidade na unidade-base do alimento, ou {@code null} se não há como converter. */
    public static BigDecimal quantidadeNaBase(Alimento a, BigDecimal quantidade, String unidade) {
        if (unidade == null || a.getBaseUnidade() == null) return null;
        if (unidade.equals(a.getBaseUnidade())) return quantidade;
        BigDecimal porUnidade = a.getGramasPorUnidade();
        if (porUnidade == null || porUnidade.signum() <= 0) return null;
        if ("un".equals(unidade) && "g".equals(a.getBaseUnidade())) return quantidade.multiply(porUnidade);
        if ("g".equals(unidade) && "un".equals(a.getBaseUnidade())) return quantidade.divide(porUnidade, 6, RoundingMode.HALF_UP);
        return null;
    }

    /** Valores do alimento na quantidade/unidade dada (arredondados a 3 casas, como o app); nulo onde não há dado. */
    public static Valores valores(Alimento a, BigDecimal quantidade, String unidade) {
        BigDecimal base = quantidade != null && quantidade.signum() > 0 ? quantidadeNaBase(a, quantidade, unidade) : null;
        BigDecimal baseQtd = a.getBaseQuantidade();
        if (base == null || baseQtd == null || baseQtd.signum() <= 0) {
            throw new ErroDaFerramenta("Não há como converter esta quantidade para a unidade-base do alimento ("
                    + a.getBaseUnidade() + "). Ajuste no editor.");
        }
        BigDecimal fator = base.divide(baseQtd, 10, RoundingMode.HALF_UP);
        return new Valores(escala(a.getKcal(), fator), escala(a.getProteina(), fator), escala(a.getCarboidrato(), fator),
                escala(a.getGordura(), fator), escala(a.getFibra(), fator));
    }

    private static BigDecimal escala(BigDecimal v, BigDecimal fator) {
        return v == null ? null : v.multiply(fator).setScale(3, RoundingMode.HALF_UP);
    }

    /**
     * Quanto do alimento de destino entrega o mesmo {@code alvo} do nutriente de referência. A quantidade sai na unidade-base do
     * destino, com 1 casa (HALF_UP), e os valores são recalculados nela (não no valor exato).
     */
    public static Equivalente equivalente(BigDecimal alvo, Macro referencia, Alimento destino) {
        BigDecimal porBase = valorDoAlimento(destino, referencia);
        BigDecimal baseQtd = destino.getBaseQuantidade();
        if (alvo == null || alvo.signum() <= 0) throw new ErroDaFerramenta("O item de origem não tem valor deste nutriente.");
        if (porBase == null || porBase.signum() <= 0 || baseQtd == null || baseQtd.signum() <= 0) {
            throw new ErroDaFerramenta("O alimento de destino não tem este nutriente cadastrado; escolha outro nutriente ou alimento.");
        }
        BigDecimal quantidade = alvo.multiply(baseQtd).divide(porBase, 1, RoundingMode.HALF_UP);
        if (quantidade.signum() <= 0) throw new ErroDaFerramenta("A quantidade equivalente ficou zerada.");
        return new Equivalente(quantidade, destino.getBaseUnidade(), valores(destino, quantidade, destino.getBaseUnidade()));
    }
}
