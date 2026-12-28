package br.com.treinos.api.integracao;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class MolduraDoEmailTest {

    @ParameterizedTest
    @ValueSource(strings = {"golpe.example", "http://x", "a@b.example", "Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "  "})
    void primeiroNomeQueAparentaLinkOuEnormeViraSoOi(String nome) {
        assertThat(MolduraDoEmail.saudacao(nome)).isEqualTo("Oi!");
        assertThat(MolduraDoEmail.saudacao("  Ana   Exemplo ")).isEqualTo("Oi, Ana!");
    }

    @Test
    void tituloParagrafoELinkSaemEscapados() {
        String html = MolduraDoEmail.moldura("Assunto", "<img>\"", MolduraDoEmail.paragrafo("<b>", MolduraDoEmail.TEXTO, 16, 0)
                + MolduraDoEmail.botao("https://exemplo.test/?a=1&b=\"2\"", "Abrir"), "aviso");
        assertThat(html).contains("&lt;img&gt;&quot;", "&lt;b&gt;", "href=\"https://exemplo.test/?a=1&amp;b=&quot;2&quot;\"")
                .doesNotContain("<img>", "<b>");
    }
}
