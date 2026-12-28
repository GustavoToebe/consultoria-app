package br.com.treinos.api.cardio;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Limites do registro de cardio, espelho de {@code app/src/dominio/registroDeCardio.ts}: o que não é campo do tipo sai nulo, e
 * a mensagem nunca repete o valor.
 */
final class LimitesDoCardio {

    /**
     * Trava de privacidade (D15): batimento médio e calorias são gravados nulos até o texto do aviso de privacidade ser aprovado
     * e publicado. Só então vira {@code true}, junto com a do app.
     */
    static final boolean BATIMENTO_E_CALORIAS_LIBERADOS = false;

    /** Lista própria do registro (a da biblioteca mais a caminhada). {@code maximoKmH} 0 = o tipo não tem distância. */
    enum Tipo {
        ESTEIRA(30, true, false, false),
        BIKE(80, false, true, false),
        ELIPTICO(40, false, true, false),
        ESCADA(0, false, true, true),
        REMO(25, false, true, false),
        CORRIDA_AO_AR_LIVRE(30, false, false, false),
        CAMINHADA(30, false, false, false),
        NATACAO(10, false, false, false),
        OUTRO(80, true, true, false);

        private final int maximoKmH;
        private final boolean inclinacao;
        private final boolean nivel;
        private final boolean andares;

        Tipo(int maximoKmH, boolean inclinacao, boolean nivel, boolean andares) {
            this.maximoKmH = maximoKmH;
            this.inclinacao = inclinacao;
            this.nivel = nivel;
            this.andares = andares;
        }

        static Tipo de(String codigo) {
            for (Tipo t : values()) {
                if (t.name().equals(codigo)) {
                    return t;
                }
            }
            return null;
        }
    }

    record Valores(Integer duracaoSeg, Integer distanciaM, BigDecimal inclinacao, BigDecimal nivel, Integer andares,
                   Integer batimentoMedio, Integer calorias, Integer esforco) {

        @Override
        public String toString() {
            return "Valores[oculto]";
        }
    }

    /** {@code motivo} nulo = os valores valem. */
    record Lido(Valores valores, String motivo) {
    }

    private LimitesDoCardio() {
    }

    static Lido ler(Tipo tipo, Valores v, boolean sensiveis) {
        Valores limpos = new Valores(v.duracaoSeg(),
                tipo.maximoKmH > 0 ? v.distanciaM() : null,
                tipo.inclinacao ? umaCasa(v.inclinacao()) : null,
                tipo.nivel ? umaCasa(v.nivel()) : null,
                tipo.andares ? v.andares() : null,
                sensiveis ? v.batimentoMedio() : null,
                sensiveis ? v.calorias() : null,
                v.esforco());
        return new Lido(limpos, motivo(tipo, limpos));
    }

    private static String motivo(Tipo tipo, Valores v) {
        if (v.duracaoSeg() == null) {
            return "Informe o tempo.";
        }
        if (v.duracaoSeg() < 10 || v.duracaoSeg() > 36_000) {
            return "O tempo precisa ficar entre 10 segundos e 10 horas.";
        }
        if (v.distanciaM() != null) {
            if (v.distanciaM() < 1 || v.distanciaM() > 500_000) {
                return "Confira a distância: até 500 km.";
            }
            // Só com inteiros, para o limite exato passar.
            if (v.distanciaM() * 3600L > tipo.maximoKmH * 1000L * v.duracaoSeg()) {
                return "A distância não combina com o tempo. Confira.";
            }
        }
        if (fora(v.inclinacao(), -10, 40)) {
            return "Inclinação de -10% a 40%.";
        }
        if (fora(v.nivel(), 0, 999)) {
            return "Nível de 0 a 999.";
        }
        if (fora(v.andares(), 1, 2000)) {
            return "Andares de 1 a 2000.";
        }
        if (fora(v.batimentoMedio(), 30, 240)) {
            return "Batimento médio de 30 a 240.";
        }
        if (fora(v.calorias(), 1, 10_000)) {
            return "Calorias de 1 a 10000.";
        }
        if (fora(v.esforco(), 0, 10)) {
            return "Esforço de 0 a 10.";
        }
        return null;
    }

    private static boolean fora(Integer v, int min, int max) {
        return v != null && (v < min || v > max);
    }

    private static boolean fora(BigDecimal v, int min, int max) {
        return v != null && (escalaAbsurda(v) || v.compareTo(BigDecimal.valueOf(min)) < 0 || v.compareTo(BigDecimal.valueOf(max)) > 0);
    }

    private static BigDecimal umaCasa(BigDecimal v) {
        return v == null || escalaAbsurda(v) ? v : v.setScale(1, RoundingMode.HALF_UP);
    }

    /** {@code 1e100000000} no JSON: arredondar montaria uma potência de 10 gigante. Sai como fora da faixa, sem arredondar. */
    private static boolean escalaAbsurda(BigDecimal v) {
        return Math.abs((long) v.scale()) > 20;
    }
}
