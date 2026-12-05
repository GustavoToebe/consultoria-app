package br.com.treinos.api.reengajamento;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Regra pura do texto do reengajamento; o app repete estes casos na prévia. Nomes fictícios. */
class TextoDoReengajamentoTest {

    @Test
    void montaComPrimeiroNomeEConsultoria() {
        assertThat(TextoDoReengajamento.montar(TextoDoReengajamento.PADRAO, "Ana Fictícia Souza", "Equipe Exemplo"))
                .isEqualTo("Oi, Ana! Faz alguns dias que você não registra um treino. Que tal voltar hoje? "
                        + "Seu treino na Equipe Exemplo está esperando.");
        assertThat(TextoDoReengajamento.montar("{primeiro_nome}, {primeiro_nome}!", "  Bia\tLima ", "X")).isEqualTo("Bia, Bia!");
        assertThat(TextoDoReengajamento.montar("Oi {primeiro_nome}", null, "X")).isEqualTo("Oi ");
    }

    @Test
    void trocaNumaPassadaSoSemReinterpretarONome() {
        // Nome com marcador ou "$" não é trocado de novo nem quebra a substituição.
        assertThat(TextoDoReengajamento.montar("{primeiro_nome} na {consultoria}", "{consultoria}", "Equipe $1"))
                .isEqualTo("{consultoria} na Equipe $1");
        assertThat(TextoDoReengajamento.montar("{consultoria}", "Ana", "\\ barra")).isEqualTo("\\ barra");
    }

    @Test
    void cortaOCorpoMontadoNoTeto() {
        String longo = "a".repeat(290);
        String corpo = TextoDoReengajamento.montar(longo + " {consultoria}", "Ana", "Equipe " + "b".repeat(100));
        assertThat(corpo.codePointCount(0, corpo.length())).isEqualTo(TextoDoReengajamento.MAXIMO_DO_CORPO);
        assertThat(corpo).endsWith("…");
        // Emoji (par substituto) no ponto do corte não é partido.
        String comEmoji = "😀".repeat(400);
        assertThat(TextoDoReengajamento.cortar(comEmoji)).isEqualTo("😀".repeat(TextoDoReengajamento.MAXIMO_DO_CORPO - 1) + "…");
        // Texto que cabe não muda.
        assertThat(TextoDoReengajamento.cortar("curto")).isEqualTo("curto");
    }

    @Test
    void validaOModelo() {
        assertThat(TextoDoReengajamento.problema(TextoDoReengajamento.PADRAO)).isNull();
        assertThat(TextoDoReengajamento.problema("Sem marcador nenhum.")).isNull();
        assertThat(TextoDoReengajamento.problema("a".repeat(300))).isNull();
        assertThat(TextoDoReengajamento.problema("a".repeat(301))).isEqualTo("Use até 300 caracteres.");
        assertThat(TextoDoReengajamento.problema("")).isEqualTo("Escreva a mensagem.");
        assertThat(TextoDoReengajamento.problema("   ")).isEqualTo("Escreva a mensagem.");
        assertThat(TextoDoReengajamento.problema(null)).isEqualTo("Escreva a mensagem.");
        assertThat(TextoDoReengajamento.problema("Oi {outro}")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("Oi {Primeiro_Nome}")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("Oi { primeiro_nome }")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("Chave solta {")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("Chave solta }")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("{{primeiro_nome}}")).isEqualTo("Use só {primeiro_nome} e {consultoria}.");
        assertThat(TextoDoReengajamento.problema("Oi <b>{primeiro_nome}</b>")).isEqualTo("Não use < nem >.");
    }
}
