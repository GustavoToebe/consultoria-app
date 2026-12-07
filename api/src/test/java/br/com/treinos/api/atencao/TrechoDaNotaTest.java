package br.com.treinos.api.atencao;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** O trecho da nota no aviso (D7, 07/12): uma linha, até 80 caracteres, em limite de palavra, "…" só se cortou. Textos fictícios. */
class TrechoDaNotaTest {

    @Test
    void curtaVemInteiraNumaLinhaSoSemReticencias() {
        assertThat(AvisosDeNotaNoTreinoService.trecho("  doeu\r\n o\tjoelho hoje  ")).isEqualTo("doeu o joelho hoje");
        String oitenta = "a".repeat(80);
        assertThat(AvisosDeNotaNoTreinoService.trecho(oitenta)).isEqualTo(oitenta);
    }

    @Test
    void longaCortaNoUltimoEspacoAteOitentaOuNoLimiteSemPartirEmoji() {
        String palavras = "palavra ".repeat(20);
        String cortada = AvisosDeNotaNoTreinoService.trecho(palavras);
        assertThat(cortada).endsWith("palavra…").hasSizeLessThanOrEqualTo(81).doesNotContain("  ");

        assertThat(AvisosDeNotaNoTreinoService.trecho("x".repeat(100))).isEqualTo("x".repeat(80) + "…");
        // Emoji (par substituto) em cima do limite: corta antes dele, nunca no meio.
        String comEmoji = "x".repeat(79) + "💪" + "y".repeat(10);
        assertThat(AvisosDeNotaNoTreinoService.trecho(comEmoji)).isEqualTo("x".repeat(79) + "…");
    }
}
