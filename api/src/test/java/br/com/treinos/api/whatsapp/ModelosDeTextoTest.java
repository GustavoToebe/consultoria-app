package br.com.treinos.api.whatsapp;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ModelosDeTextoTest {

    @Test
    void lembreteAntesDoVencimentoNaoTerminaEmVariavel() {
        // A Meta recusa o modelo que termina em variável, mesmo com pontuação depois dela.
        assertThat(ModelosDeTexto.sugerido(TipoDeAviso.ANTES)).contains("{{4}}").doesNotMatch(".*\\}\\}[\\p{P}\\s]*");
    }
}
