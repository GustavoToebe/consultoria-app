package br.com.treinos.api.agente.identidade;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** O assistente só guarda preferência quando o treinador pediu NA mensagem do turno. */
class FerramentasDeMemoriaTest {

    @Test
    void soPedidoExplicitoDeLembrarGuardarOuMemorizarLibera() {
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar("Lembre que prefiro séries de 12")).isTrue();
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar("GUARDE isso: costas = dorsais")).isTrue();
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar("Pode memorizar o apelido?")).isTrue();
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar("Troque o supino do João")).isFalse();
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar("")).isFalse();
        assertThat(FerramentasDeMemoria.treinadorPediuParaGuardar(null)).isFalse();
    }
}
