package br.com.treinos.api.cardio;

import br.com.treinos.api.cardio.LimitesDoCardio.Tipo;
import br.com.treinos.api.cardio.LimitesDoCardio.Valores;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

/** Espelho de {@code app/src/dominio/registroDeCardio.test.ts}: limites por campo e o que cada tipo guarda. */
class LimitesDoCardioTest {

    @Test
    void tempoDistanciaEVelocidadeNoLimiteExato() {
        assertThat(motivo(Tipo.ESTEIRA, valores(null, null))).isEqualTo("Informe o tempo.");
        String tempo = "O tempo precisa ficar entre 10 segundos e 10 horas.";
        assertThat(motivo(Tipo.ESTEIRA, valores(9, null))).isEqualTo(tempo);
        assertThat(motivo(Tipo.ESTEIRA, valores(36_001, null))).isEqualTo(tempo);
        assertThat(motivo(Tipo.ESTEIRA, valores(10, null))).isNull();
        assertThat(motivo(Tipo.ESTEIRA, valores(36_000, null))).isNull();
        assertThat(motivo(Tipo.BIKE, valores(36_000, 500_001))).isEqualTo("Confira a distância: até 500 km.");
        assertThat(motivo(Tipo.BIKE, valores(36_000, 500_000))).isNull(); // 80 km/h por 10 h não estoura o inteiro
        assertThat(motivo(Tipo.BIKE, valores(3600, 0))).isEqualTo("Confira a distância: até 500 km.");
        String velocidade = "A distância não combina com o tempo. Confira.";
        for (var caso : java.util.Map.of(Tipo.CORRIDA_AO_AR_LIVRE, 30, Tipo.ESTEIRA, 30, Tipo.CAMINHADA, 30, Tipo.BIKE, 80,
                Tipo.OUTRO, 80, Tipo.ELIPTICO, 40, Tipo.REMO, 25, Tipo.NATACAO, 10).entrySet()) {
            int limite = caso.getValue() * 1000; // metros em 1 hora
            assertThat(motivo(caso.getKey(), valores(3600, limite))).as(caso.getKey().name()).isNull();
            assertThat(motivo(caso.getKey(), valores(3600, limite + 1))).as(caso.getKey().name()).isEqualTo(velocidade);
        }
    }

    @Test
    void cadaCampoTemAFaixaEAMensagemSemOValor() {
        assertThat(motivo(Tipo.OUTRO, comExtras("-10.1", null, null, null, null, null))).isEqualTo("Inclinação de -10% a 40%.");
        assertThat(motivo(Tipo.OUTRO, comExtras("40.1", null, null, null, null, null))).isEqualTo("Inclinação de -10% a 40%.");
        assertThat(motivo(Tipo.OUTRO, comExtras("40.04", null, null, null, null, null))).isNull(); // arredonda antes, como o app
        assertThat(motivo(Tipo.BIKE, comExtras(null, "999.1", null, null, null, null))).isEqualTo("Nível de 0 a 999.");
        assertThat(motivo(Tipo.ESCADA, comExtras(null, null, 2001, null, null, null))).isEqualTo("Andares de 1 a 2000.");
        assertThat(motivo(Tipo.ESCADA, comExtras(null, null, 0, null, null, null))).isEqualTo("Andares de 1 a 2000.");
        assertThat(motivo(Tipo.OUTRO, comExtras(null, null, null, 29, null, null))).isEqualTo("Batimento médio de 30 a 240.");
        assertThat(motivo(Tipo.OUTRO, comExtras(null, null, null, null, 10_001, null))).isEqualTo("Calorias de 1 a 10000.");
        assertThat(motivo(Tipo.OUTRO, comExtras(null, null, null, null, null, 11))).isEqualTo("Esforço de 0 a 10.");
        assertThat(motivo(Tipo.OUTRO, comExtras("-10", "0", null, 240, 1, 0))).isNull();
    }

    @Test
    void expoenteAbsurdoRecusaSemTravar() {
        assertTimeoutPreemptively(Duration.ofSeconds(2), () -> {
            for (String valor : new String[]{"1e100000000", "1e-100000000"}) {
                assertThat(motivo(Tipo.BIKE, comExtras(null, valor, null, null, null, null))).isEqualTo("Nível de 0 a 999.");
            }
        });
    }

    @Test
    void campoDeOutroTipoEBatimentoComATravaSaemNulosSemRecusar() {
        var tudo = new Valores(600, 1000, new BigDecimal("2"), new BigDecimal("5"), 10, 999, 99_999, 7);
        var escada = LimitesDoCardio.ler(Tipo.ESCADA, tudo, false);
        assertThat(escada.motivo()).isNull();
        assertThat(escada.valores().distanciaM()).isNull();
        assertThat(escada.valores().inclinacao()).isNull();
        assertThat(escada.valores().andares()).isEqualTo(10);
        assertThat(escada.valores().batimentoMedio()).isNull();
        assertThat(escada.valores().calorias()).isNull();
        assertThat(escada.valores().esforco()).isEqualTo(7);
        var corrida = LimitesDoCardio.ler(Tipo.CORRIDA_AO_AR_LIVRE, tudo, false).valores();
        assertThat(corrida.nivel()).isNull();
        assertThat(corrida.andares()).isNull();
        assertThat(corrida.distanciaM()).isEqualTo(1000);
        // Só com o texto de privacidade publicado os dois entram (e passam a valer os limites).
        assertThat(LimitesDoCardio.BATIMENTO_E_CALORIAS_LIBERADOS).isFalse();
        assertThat(LimitesDoCardio.ler(Tipo.ESCADA, tudo, true).motivo()).isEqualTo("Batimento médio de 30 a 240.");
    }

    private static String motivo(Tipo tipo, Valores v) {
        return LimitesDoCardio.ler(tipo, v, true).motivo();
    }

    private static Valores valores(Integer duracao, Integer distancia) {
        return new Valores(duracao, distancia, null, null, null, null, null, null);
    }

    private static Valores comExtras(String inclinacao, String nivel, Integer andares, Integer batimento, Integer calorias,
                                     Integer esforco) {
        return new Valores(600, null, inclinacao == null ? null : new BigDecimal(inclinacao),
                nivel == null ? null : new BigDecimal(nivel), andares, batimento, calorias, esforco);
    }
}
