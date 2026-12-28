package br.com.treinos.api.avaliacoes;

import java.math.BigDecimal;

/** Unidade em que os perímetros foram medidos. Guardado como veio: nada é convertido. */
public enum Unidade {
    CM(5, 300, "cm"), POL(2, 120, "polegadas");

    final BigDecimal minimo;
    final BigDecimal maximo;
    final String rotulo;

    Unidade(int minimo, int maximo, String rotulo) {
        this.minimo = BigDecimal.valueOf(minimo);
        this.maximo = BigDecimal.valueOf(maximo);
        this.rotulo = rotulo;
    }
}
