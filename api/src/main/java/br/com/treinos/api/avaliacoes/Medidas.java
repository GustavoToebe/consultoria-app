package br.com.treinos.api.avaliacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Os vinte perímetros, na unidade da linha ({@link Unidade}). Nulo = não medido (nunca zero). São as colunas da avaliação e da
 * coleta (V330/V331) e o {@code medidas} do JSON. Espelho em {@code app/src/dominio/avaliacaoFisica.ts}. Dado sensível: nunca em log.
 */
@Embeddable
public record Medidas(
        @Column(name = "braco_direito_cm") BigDecimal bracoDireito,
        @Column(name = "braco_esquerdo_cm") BigDecimal bracoEsquerdo,
        @Column(name = "peitoral_cm") BigDecimal peitoral,
        @Column(name = "cintura_cm") BigDecimal cintura,
        @Column(name = "abdomen_cm") BigDecimal abdomen,
        @Column(name = "quadril_cm") BigDecimal quadril,
        @Column(name = "coxa_direita_cm") BigDecimal coxaDireita,
        @Column(name = "coxa_esquerda_cm") BigDecimal coxaEsquerda,
        @Column(name = "panturrilha_direita_cm") BigDecimal panturrilhaDireita,
        @Column(name = "panturrilha_esquerda_cm") BigDecimal panturrilhaEsquerda,
        @Column(name = "pescoco_cm") BigDecimal pescoco,
        @Column(name = "ombro_cm") BigDecimal ombro,
        @Column(name = "braco_direito_contraido_cm") BigDecimal bracoDireitoContraido,
        @Column(name = "braco_esquerdo_contraido_cm") BigDecimal bracoEsquerdoContraido,
        @Column(name = "antebraco_direito_cm") BigDecimal antebracoDireito,
        @Column(name = "antebraco_esquerdo_cm") BigDecimal antebracoEsquerdo,
        @Column(name = "punho_direito_cm") BigDecimal punhoDireito,
        @Column(name = "punho_esquerdo_cm") BigDecimal punhoEsquerdo,
        @Column(name = "tornozelo_direito_cm") BigDecimal tornozeloDireito,
        @Column(name = "tornozelo_esquerdo_cm") BigDecimal tornozeloEsquerdo) {

    /** As chaves do JSON, na ordem das colunas. */
    public static final List<String> CAMPOS = List.of("bracoDireito", "bracoEsquerdo", "peitoral", "cintura", "abdomen", "quadril",
            "coxaDireita", "coxaEsquerda", "panturrilhaDireita", "panturrilhaEsquerda", "pescoco", "ombro", "bracoDireitoContraido",
            "bracoEsquerdoContraido", "antebracoDireito", "antebracoEsquerdo", "punhoDireito", "punhoEsquerdo", "tornozeloDireito",
            "tornozeloEsquerdo");

    public static final Medidas VAZIAS = de(Map.of());

    /** Na ordem de {@link #CAMPOS}; a chave é o nome do campo no JSON (o {@code field} do erro é {@code medidas.<chave>}). */
    public Map<String, BigDecimal> porCampo() {
        BigDecimal[] v = {bracoDireito, bracoEsquerdo, peitoral, cintura, abdomen, quadril, coxaDireita, coxaEsquerda,
                panturrilhaDireita, panturrilhaEsquerda, pescoco, ombro, bracoDireitoContraido, bracoEsquerdoContraido, antebracoDireito,
                antebracoEsquerdo, punhoDireito, punhoEsquerdo, tornozeloDireito, tornozeloEsquerdo};
        Map<String, BigDecimal> m = new LinkedHashMap<>();
        for (int i = 0; i < v.length; i++) {
            m.put(CAMPOS.get(i), v[i]);
        }
        return m;
    }

    public static Medidas de(Map<String, BigDecimal> m) {
        return new Medidas(m.get("bracoDireito"), m.get("bracoEsquerdo"), m.get("peitoral"), m.get("cintura"), m.get("abdomen"),
                m.get("quadril"), m.get("coxaDireita"), m.get("coxaEsquerda"), m.get("panturrilhaDireita"),
                m.get("panturrilhaEsquerda"), m.get("pescoco"), m.get("ombro"), m.get("bracoDireitoContraido"),
                m.get("bracoEsquerdoContraido"), m.get("antebracoDireito"), m.get("antebracoEsquerdo"), m.get("punhoDireito"),
                m.get("punhoEsquerdo"), m.get("tornozeloDireito"), m.get("tornozeloEsquerdo"));
    }

    @Override
    public String toString() {
        return "Medidas[...]";
    }
}
