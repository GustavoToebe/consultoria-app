package br.com.treinos.api.ciclo;

/** O momento informado pela aluna. Só o {@link #CICLO_NATURAL} tem dia, fase, previsão e registro de menstruação. */
public enum TipoDeMomento {
    CICLO_NATURAL, ANTICONCEPCIONAL_HORMONAL, GESTANTE, POS_PARTO, MENOPAUSA, SEM_MENSTRUAR, PREFIRO_NAO_DIZER
}
