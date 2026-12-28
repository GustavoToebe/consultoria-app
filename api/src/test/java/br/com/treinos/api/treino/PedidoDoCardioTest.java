package br.com.treinos.api.treino;

import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.Cardio.Intervalos;
import br.com.treinos.api.treino.ConteudoTreino.ModoDeCardio;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/** Os mesmos vetores de {@code app/src/dominio/cardio.test.ts}: o tempo do pedido tem de bater com o do app. */
class PedidoDoCardioTest {

    private static Cardio intervalado(int trabalho, int descanso, int voltas, Integer aquecimento, Integer desaquecimento) {
        return new Cardio(null, null, null, 5, new Intervalos(trabalho, descanso, voltas), ModoDeCardio.INTERVALADO, null,
                aquecimento, desaquecimento, null, null);
    }

    @Test
    void intervaladoSomaAsFasesSemRecuperacaoDepoisDaUltima() {
        // HIIT curto: 5 min + 10 x 30 s + 9 x 30 s + 5 min. SIT: 4 min + 6 x 30 s + 5 x 3 min + 3 min.
        assertThat(PedidoDoCardio.de(intervalado(30, 30, 10, 300, 300))).isEqualTo(new PedidoDoCardio(1170, null));
        assertThat(PedidoDoCardio.de(intervalado(30, 180, 6, 240, 180))).isEqualTo(new PedidoDoCardio(1500, null));
    }

    @Test
    void dadoAntigoEContinuo() {
        Intervalos i = new Intervalos(30, 60, 8);
        assertThat(PedidoDoCardio.de(new Cardio(null, null, null, 4, i)).duracaoSeg()).isEqualTo(660); // 8 x 30 s + 7 x 60 s
        assertThat(PedidoDoCardio.de(new Cardio(30, null, null, 4, i)).duracaoSeg()).isEqualTo(1800);
        assertThat(PedidoDoCardio.de(new Cardio(30, new BigDecimal("5.5"), null, null, null)))
                .isEqualTo(new PedidoDoCardio(1800, 5500));
        assertThat(PedidoDoCardio.de(new Cardio(null, new BigDecimal("5"), null, null, null)))
                .isEqualTo(new PedidoDoCardio(null, 5000));
        assertThat(PedidoDoCardio.de(new Cardio(null, null, null, 2, null))).isNull();
        assertThat(PedidoDoCardio.de(null)).isNull();
    }
}
