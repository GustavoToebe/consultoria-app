package br.com.treinos.api.comunicacao.tags;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;

class RenderizadorDeTagsTest {

    @Test
    void catalogoNaoExpoeDadosSensiveisLgpd() {
        List<String> proibidos = List.of("PESO", "DIETA", "CPF", "ENDERECO", "OBJETIVO", "IDADE", "NASCIMENTO", "CLINIC", "LESAO");
        for (CatalogoDeTags.Tag tag : CatalogoDeTags.todas()) {
            String upper = tag.codigo().toUpperCase(Locale.ROOT);
            for (String proibido : proibidos) {
                assertThat(upper).as("Tag %s não pode expor dado sensível (%s)", tag.codigo(), proibido)
                        .doesNotContain(proibido);
            }
        }
        assertThat(CatalogoDeTags.porCodigo()).containsKey("#ANIVERSARIO.DIA_MES#");
        assertThat(CatalogoDeTags.porCodigo()).containsKey("#DATA.HOJE#");
    }

    @Test
    void tagsDoRetornaSomenteTagsPermitidasParaOTipo() {
        assertThat(CatalogoDeTags.tagsDo(TipoLayout.INTERESSADO))
                .extracting(CatalogoDeTags.Tag::codigo)
                .containsExactlyInAnyOrder("#PESSOA.NOME#", "#PESSOA.PRIMEIRO_NOME#", "#CONSULTORIA.NOME#", "#PROPOSTA.PLANO#",
                        "#PROPOSTA.VALOR#");

        // Só o que a tela de parabéns preenche: o resto chegaria cru ao aluno.
        assertThat(CatalogoDeTags.tagsDo(TipoLayout.ANIVERSARIO))
                .extracting(CatalogoDeTags.Tag::codigo)
                .containsExactlyInAnyOrder("#ANIVERSARIO.DIA_MES#", "#PESSOA.NOME#", "#PESSOA.PRIMEIRO_NOME#", "#CONSULTORIA.NOME#");

        assertThat(CatalogoDeTags.tagsDo(TipoLayout.COBRANCA))
                .extracting(CatalogoDeTags.Tag::codigo)
                .contains("#DATA.HOJE#", "#COBRANCA.VALOR#")
                .doesNotContain("#PROPOSTA.PLANO#");

        assertThat(CatalogoDeTags.tagsDo(null)).isEmpty();
    }

    @Test
    void renderizarSubstituiSemEscaparHtmlNoWhatsApp() {
        var ctx = ContextoDeEnvio.exemplo("Equipe A & B <Top>", "(11) 98888-0000", "contato@equipe.app");
        String texto = "Oi, #PESSOA.PRIMEIRO_NOME#! Bem-vinda à #CONSULTORIA.NOME# (#COBRANCA.VALOR#).";

        String resultado = RenderizadorDeTags.renderizar(texto, TipoEnvio.WHATSAPP, ctx);

        assertThat(resultado).isEqualTo("Oi, Marina! Bem-vinda à Equipe A & B <Top> (R$ 290,00).");
    }

    @Test
    void renderizarEscapaHtmlEmEmailEImpressao() {
        var ctx = ContextoDeEnvio.exemplo("Consultoria <script>alert(1)</script> & \"Força\"", null, null);
        String html = "<p>Olá, #PESSOA.PRIMEIRO_NOME# da #CONSULTORIA.NOME#!</p>";

        String email = RenderizadorDeTags.renderizar(html, TipoEnvio.EMAIL, ctx);
        String impressao = RenderizadorDeTags.renderizar(html, TipoEnvio.IMPRESSAO, ctx);

        String esperado = "<p>Olá, Marina da Consultoria &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Força&quot;!</p>";
        assertThat(email).isEqualTo(esperado);
        assertThat(impressao).isEqualTo(esperado);
    }

    @Test
    void renderizarSemLinhasVaziasRemoveLinhasQueFicaramEmBranco() {
        var ctx = new ContextoDeEnvio(
                "Consultoria Teste", null, null,
                "Carlos Silva", "carlos@exemplo.app", null,
                null, null, null, null, null, null,
                null, null, null, null, null, null,
                null, null, null, null, null, null
        );
        String template = "Olá, #PESSOA.PRIMEIRO_NOME#!\n#PROPOSTA.PLANO#\n   \nConte com a #CONSULTORIA.NOME#.";

        String resultado = RenderizadorDeTags.renderizarSemLinhasVazias(template, TipoEnvio.WHATSAPP, ctx);

        assertThat(resultado).isEqualTo("Olá, Carlos!\nConte com a Consultoria Teste.");
    }

    @Test
    void tagsDesconhecidasDetectaInexistentesEIncompativeisComTipo() {
        String conteudo = "Oi #PESSOA.PRIMEIRO_NOME#, #ALUNO.CPF#, #COBRANCA.VALOR#, #ALUNO.CPF#, #INEXISTENTE#";

        List<String> errosAniversario = RenderizadorDeTags.tagsDesconhecidas(conteudo, TipoLayout.ANIVERSARIO);
        List<String> errosCobranca = RenderizadorDeTags.tagsDesconhecidas(conteudo, TipoLayout.COBRANCA);

        assertThat(errosAniversario).containsExactly("#ALUNO.CPF#", "#COBRANCA.VALOR#", "#INEXISTENTE#");
        assertThat(errosCobranca).containsExactly("#ALUNO.CPF#", "#INEXISTENTE#");
    }

    @Test
    void valorDaTagEPrimeiroNomeLidamComNulosEBrancos() {
        var ctx = ContextoDeEnvio.exemplo(null, "", "  ");
        assertThat(ctx.consultoriaNome()).isEqualTo("Consultoria Exemplo");
        assertThat(ctx.primeiroNome()).isEqualTo("Marina");
        assertThat(RenderizadorDeTags.valorDaTag("#PESSOA.PRIMEIRO_NOME#", ctx)).isEqualTo("Marina");
        assertThat(RenderizadorDeTags.valorDaTag("PESSOA.PRIMEIRO_NOME", ctx)).isEqualTo("Marina");
        assertThat(RenderizadorDeTags.valorDaTag("#DATA.HOJE#", ctx)).matches("\\d{2}/\\d{2}/\\d{4}");
        assertThat(RenderizadorDeTags.valorDaTag("DESCONHECIDA", ctx)).isEmpty();
        assertThat(RenderizadorDeTags.valorDaTag("#PESSOA.NOME#", null)).isEmpty();
    }
}
