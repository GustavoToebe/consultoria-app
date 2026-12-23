package br.com.treinos.api.gamificacao.regras;

public enum Raridade {
    COMUM("Comum", 15), RARO("Raro", 40), EPICO("Épico", 80), LENDARIO("Lendário", 150);

    private final String nome;
    private final int xp;

    Raridade(String nome, int xp) {
        this.nome = nome;
        this.xp = xp;
    }

    public String nome() {
        return nome;
    }

    public int xp() {
        return xp;
    }
}
