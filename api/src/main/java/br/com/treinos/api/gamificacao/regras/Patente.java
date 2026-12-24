package br.com.treinos.api.gamificacao.regras;

import java.util.List;
import java.util.stream.IntStream;

/** As patentes e o XP em que começa cada divisão (III, II, I). Lenda não tem divisão. */
public enum Patente {
    FERRO("Ferro", 0, 80, 160),
    BRONZE("Bronze", 250, 410, 580),
    PRATA("Prata", 750, 1030, 1310),
    OURO("Ouro", 1600, 2060, 2530),
    PLATINA("Platina", 3000, 3660, 4330),
    DIAMANTE("Diamante", 5000, 6000, 7000),
    MESTRE("Mestre", 8000, 9330, 10660),
    LENDA("Lenda", 12000);

    private final String nome;
    private final long[] inicios;

    Patente(String nome, long... inicios) {
        this.nome = nome;
        this.inicios = inicios;
    }

    public String nome() {
        return nome;
    }

    /** O texto do aviso de patente nova, com o artigo de cada uma. */
    public String chegada() {
        String artigo = switch (this) {
            case PRATA, PLATINA, LENDA -> "à";
            case MESTRE -> "a";
            default -> "ao";
        };
        return "Você chegou " + artigo + " " + nome + "!";
    }

    /**
     * @param divisao  3, 2 ou 1; nulo na Lenda
     * @param inicio   XP em que a divisão atual começa
     * @param proximo  XP em que começa o próximo passo; nulo na Lenda
     */
    public record Posto(Patente patente, Integer divisao, long inicio, Long proximo) {
    }

    public record Degrau(Integer divisao, long xp) {
    }

    /** As divisões desta patente, da III à I, com o XP em que cada uma começa. */
    public List<Degrau> degraus() {
        return IntStream.range(0, inicios.length).mapToObj(d -> new Degrau(divisao(d), inicios[d])).toList();
    }

    private Integer divisao(int d) {
        return inicios.length == 1 ? null : 3 - d;
    }

    public static Posto de(long xp) {
        Patente[] todas = values();
        for (int p = todas.length - 1; p >= 0; p--) {
            long[] inicios = todas[p].inicios;
            for (int d = inicios.length - 1; d >= 0; d--) {
                if (xp >= inicios[d]) {
                    Long proximo = d + 1 < inicios.length ? Long.valueOf(inicios[d + 1])
                            : p + 1 < todas.length ? Long.valueOf(todas[p + 1].inicios[0]) : null;
                    return new Posto(todas[p], todas[p].divisao(d), inicios[d], proximo);
                }
            }
        }
        return de(0);
    }
}
