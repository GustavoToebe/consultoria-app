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
            "lombar travou", "dor na lombar", "incômodo na lombar", "formigamento na mão", "a barra travou", "ouvi um estalo", "Dores fortes", "treino bom\ndor no fim",
            "pancada no joelho", "acordei com a lombar latejando", "Perna DOLORIDA", "tornozelo inchado", "senti duas fisgadas", "travei o pescoço",
            "pontada no quadril", "torci o pé", "mão formigando", "dormência no braço", "não aguentei de dor", "sem aquecer senti dor",
            "sem dor no ombro, mas pancada no joelho", "sem dor no começo e depois dor forte", "não parou de doer", "não fico sem dor",
            "não passa a dor", "não melhorou a dor", "não, dor no ombro", "não treinei\ndor nas costas", "parou de treinar de dor",
            "parou de dor", "não doeu tanto quanto ontem", "sem muita dor"})
    void menciona(String texto) {
        assertThat(DorNaNota.menciona(texto)).isTrue();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"Treino melhor que o de ontem", "Corredor de 10 km", "Subi a carga", "substitui pela máquina",
            "Hoje sem dor nenhuma", "Remada dorsal", "Dormi mal", "sem dor", "não doeu", "Não doeu nada.", "parou de doer", "parei de sentir dor",
            "sem nenhuma dor", "não senti dor", "não estou com dor", "nem dor", "nenhuma dor hoje", "NÃO SENTI NENHUMA DOR", "não dói mais",
            "treino sem dores e sem incômodo", "não senti dor nem incômodo", "sem sentir dor"})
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
