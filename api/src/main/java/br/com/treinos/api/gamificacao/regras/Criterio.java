package br.com.treinos.api.gamificacao.regras;

/** O que cada emblema conta; para cada critério o cálculo entrega a lista das datas em que o contador subiu. */
public enum Criterio {
    DIAS_DE_TREINO, SEQUENCIA, SEMANAS_CUMPRIDAS, DIAS_DE_RECORDE, SERIES, DIAS_DE_MOBILIDADE, CICLOS_FECHADOS,
    ATUALIZACOES_NO_PRAZO, MESES_DE_CASA, PUBLICACOES, ENQUETES, DIAS_DE_DIETA, DIAS_DE_AGUA, VOLTOU, VIRADA, ANO_INTEIRO,
    /** Cardio a pé, um degrau por km: o maior num só registro e a soma de todos. */
    KM_NUM_CARDIO, KM_DE_CARDIO
}
