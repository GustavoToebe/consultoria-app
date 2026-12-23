package br.com.treinos.api.gamificacao.regras;

public enum Raridade {
    COMUM(15), RARO(40), EPICO(80), LENDARIO(150);

    private final int xp;

    Raridade(int xp) {
        this.xp = xp;
    }

    public int xp() {
        return xp;
    }
}
