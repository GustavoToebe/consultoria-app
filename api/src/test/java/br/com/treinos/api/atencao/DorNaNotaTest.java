package br.com.treinos.api.atencao;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

/** Palavras de dor: sem acento, sem diferenciar maiúsculas, palavra inteira e no texto inteiro. Textos fictícios. */
class DorNaNotaTest {

    @ParameterizedTest
    @ValueSource(strings = {"Meu joelho dói no agachamento", "Senti DOR no ombro", "o joelho está doendo", "Lesão antiga voltou", "me machuquei... machuquei o pulso",
            "lombar travou", "dor na lombar", "incômodo na lombar", "formigamento na mão", "a barra travou", "ouvi um estalo", "Dores fortes", "treino bom\ndor no fim"})
    void menciona(String texto) {
        assertThat(DorNaNota.menciona(texto)).isTrue();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"Treino melhor que o de ontem", "Corredor de 10 km", "Subi a carga", "substitui pela máquina"})
    void naoMenciona(String texto) {
        assertThat(DorNaNota.menciona(texto)).isFalse();
    }

    @Test
    void leOTextoInteiroENaoSoOTrecho() {
        String texto = "Subi a carga. ".repeat(10) + "Senti dor no ombro";
        assertThat(AvisosDeNotaNoTreinoService.trecho(texto)).doesNotContain("dor");
        assertThat(DorNaNota.menciona(texto)).isTrue();
    }
}
