package br.com.treinos.api.gamificacao.regras;

/** A forma do emblema. {@link #DIARIO} é privada; ela e {@link #CARDIO} não valem XP. */
public enum Familia {
    PRESENCA("Presença"), SEQUENCIA("Sequência"), SEMANA("Semana cumprida"), RECORDE("Recorde"), SERIES("Séries"),
    MOBILIDADE("Mobilidade"), CARDIO("Cardio"), CICLO("Ciclo fechado"), ACOMPANHAMENTO("Acompanhamento"), TEMPO_DE_CASA("Tempo de casa"),
    TURMA("Turma"), DIARIO("Diário"), SECRETO("Secretos");

    private final String nome;

    Familia(String nome) {
        this.nome = nome;
    }

    public String nome() {
        return nome;
    }
}
