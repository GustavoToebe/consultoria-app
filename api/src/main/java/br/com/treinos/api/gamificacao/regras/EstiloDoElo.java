package br.com.treinos.api.gamificacao.regras;

import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Set;

/**
 * O desenho do elo que o aluno escolhe; elo, divisão e XP não mudam. A consultoria desliga os que não quiser, menos o
 * {@code LAPIDADO}. Espelho: {@code app/src/dominio/estilosDoElo.ts}.
 */
public enum EstiloDoElo {
    LAPIDADO, ANILHAS, HALTER, KETTLEBELL, CINTURAO;

    /** O que aparece: a escolha enquanto estiver liberada. A escolha gravada não muda. */
    public static EstiloDoElo efetivo(EstiloDoElo escolhido, Set<EstiloDoElo> desligados) {
        return escolhido == null || desligados.contains(escolhido) ? LAPIDADO : escolhido;
    }

    public static List<EstiloDoElo> liberados(Set<EstiloDoElo> desligados) {
        return Arrays.stream(values()).filter(e -> e == LAPIDADO || !desligados.contains(e)).toList();
    }

    /** O inverso: o que sobra fora da lista dos liberados. */
    public static List<EstiloDoElo> desligados(Collection<EstiloDoElo> liberados) {
        return Arrays.stream(values()).filter(e -> e != LAPIDADO && !liberados.contains(e)).toList();
    }
}
