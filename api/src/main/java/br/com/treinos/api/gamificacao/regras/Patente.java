package br.com.treinos.api.gamificacao.regras;

import java.util.List;
import java.util.stream.IntStream;

/**
 * As patentes e o XP em que começa cada divisão (III, II, I). Lenda não tem divisão. Duas escalas: a permanente (antes de
 * {@link Temporada#INICIO} e na Pré-temporada) e a da temporada.
 */
public enum Patente {
    FERRO("Ferro", new long[] {0, 80, 160}, new long[] {0, 50, 100}),
    BRONZE("Bronze", new long[] {250, 410, 580}, new long[] {150, 208, 267}),
    PRATA("Prata", new long[] {750, 1030, 1310}, new long[] {325, 383, 442}),
    OURO("Ouro", new long[] {1600, 2060, 2530}, new long[] {500, 558, 617}),
    PLATINA("Platina", new long[] {3000, 3660, 4330}, new long[] {675, 733, 792}),
    DIAMANTE("Diamante", new long[] {5000, 6000, 7000}, new long[] {850, 900, 950}),
    MESTRE("Mestre", new long[] {8000, 9330, 10660}, new long[] {1000, 1050, 1100}),
    LENDA("Lenda", new long[] {12000}, new long[] {1150});

    public enum Escala { PERMANENTE, TEMPORADA }

    private final String nome;
    private final long[] permanente;
    private final long[] temporada;

    Patente(String nome, long[] permanente, long[] temporada) {
        this.nome = nome;
        this.permanente = permanente;
        this.temporada = temporada;
    }

    private long[] inicios(Escala escala) {
        return escala == Escala.TEMPORADA ? temporada : permanente;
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
    public List<Degrau> degraus(Escala escala) {
        long[] inicios = inicios(escala);
        return IntStream.range(0, inicios.length).mapToObj(d -> new Degrau(divisao(d), inicios[d])).toList();
    }

    private Integer divisao(int d) {
        return permanente.length == 1 ? null : 3 - d;
    }

    public static Posto de(long xp, Escala escala) {
        Patente[] todas = values();
        for (int p = todas.length - 1; p >= 0; p--) {
            long[] inicios = todas[p].inicios(escala);
            for (int d = inicios.length - 1; d >= 0; d--) {
                if (xp >= inicios[d]) {
                    Long proximo = d + 1 < inicios.length ? Long.valueOf(inicios[d + 1])
                            : p + 1 < todas.length ? Long.valueOf(todas[p + 1].inicios(escala)[0]) : null;
                    return new Posto(todas[p], todas[p].divisao(d), inicios[d], proximo);
                }
            }
        }
        return de(0, escala);
    }
}
