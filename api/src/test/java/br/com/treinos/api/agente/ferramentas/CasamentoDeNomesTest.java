package br.com.treinos.api.agente.ferramentas;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;

class CasamentoDeNomesTest {

    private final CasamentoDeNomes<String> casamento =
            new CasamentoDeNomes<>(List.of("Supino Máquina", "Supino-Maquina", "Agachamento Livre"), Function.identity());

    @Test
    void nomeExatoVemAntesEChaveAmbiguaNaoCasaSozinha() {
        assertThat(casamento.igual("supino máquina")).isEqualTo("Supino Máquina");
        assertThat(casamento.igual("SUPINO-MAQUINA")).isEqualTo("Supino-Maquina");
        assertThat(casamento.igual("Supino, Máquina")).isNull();
        assertThat(casamento.parecidos("Supino, Máquina")).containsExactly("Supino Máquina", "Supino-Maquina");
        assertThat(casamento.igual("agachamento-livre")).isEqualTo("Agachamento Livre");
    }
}
