package br.com.treinos.api.contratos;

import br.com.treinos.api.contratos.CamposDoContrato.Campo;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** Testes unitários da sintaxe {@code #CONTEXTO.CAMPO#}, aliases antigos e sanitização HTML de contratos. */
class CamposDoContratoTagsTest {

    @Test
    void reconheceTodasAs19TagsOficiaisEOs12AliasesAntigos() {
        assertThat(Campo.values()).hasSize(19);
        assertThat(CamposDoContrato.codigos()).containsExactly(
                "#ALUNO.NOME#", "#ALUNO.CPF#", "#ALUNO.ENDERECO#", "#ALUNO.EMAIL#", "#ALUNO.TELEFONE#",
                "#RESPONSAVEL.NOME#", "#RESPONSAVEL.CPF#", "#CONSULTORIA.NOME#", "#DATA.GERACAO#",
                "#CONTRATACAO.PLANO#", "#CONTRATACAO.MODALIDADE#", "#CONTRATACAO.VALOR_TOTAL#",
                "#CONTRATACAO.ENTRADA_VALOR#", "#CONTRATACAO.ENTRADA_DATA#", "#CONTRATACAO.PARCELAS#",
                "#CONTRATACAO.PARCELA_VALOR#", "#CONTRATACAO.DIA_VENCIMENTO#",
                "#CONTRATACAO.VIGENCIA_INICIO#", "#CONTRATACAO.VIGENCIA_FIM#");

        String textoMisto = "Aluno #ALUNO.NOME# (#ALUNO.EMAIL#, #ALUNO.TELEFONE#), CPF {aluno_cpf}, "
                + "modalidade #CONTRATACAO.MODALIDADE#, entrada #CONTRATACAO.ENTRADA_VALOR# em #CONTRATACAO.ENTRADA_DATA#, "
                + "parcela #CONTRATACAO.PARCELA_VALOR# todo dia #CONTRATACAO.DIA_VENCIMENTO# e {data}.";

        Set<Campo> usados = CamposDoContrato.usados(textoMisto);
        assertThat(usados).containsExactlyInAnyOrder(
                Campo.ALUNO_NOME, Campo.ALUNO_EMAIL, Campo.ALUNO_TELEFONE, Campo.ALUNO_CPF,
                Campo.MODALIDADE, Campo.ENTRADA_VALOR, Campo.ENTRADA_DATA,
                Campo.PARCELA_VALOR, Campo.DIA_VENCIMENTO, Campo.DATA);
        assertThat(CamposDoContrato.desconhecidos(textoMisto)).isZero();
    }

    @Test
    void contaTagsDesconhecidasEmAmbasAsSintaxesSemFalsoPositivo() {
        String texto = "Item #1 de #ALUNO.NOME#, tag inválida #ALUNO.INEXISTENTE# e {outra_invalida}.";
        assertThat(CamposDoContrato.usados(texto)).containsExactly(Campo.ALUNO_NOME);
        assertThat(CamposDoContrato.desconhecidos(texto)).isEqualTo(2);
    }

    @Test
    void escapaValoresHtmlQuandoModeloContemHtml() {
        String modeloHtml = "<p>Contratante: <strong>#ALUNO.NOME#</strong></p>";
        String preenchido = CamposDoContrato.preencher(modeloHtml,
                Map.of(Campo.ALUNO_NOME, "Maria <script>alert(\"x\")</script> & Cia"));

        assertThat(preenchido)
                .isEqualTo("<p>Contratante: <strong>Maria &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Cia</strong></p>");
    }

    @Test
    void modeloDeTextoPuroGuardaOValorLiteralMesmoComTag() {
        String modeloTexto = "Contratante: #ALUNO.NOME#, plano {plano}.";
        assertThat(SanitizadorHtmlContrato.pareceHtml(modeloTexto)).isFalse();

        assertThat(CamposDoContrato.preencher(modeloTexto, Map.of(Campo.ALUNO_NOME, "Ana <b>", Campo.PLANO, "Mensal > 3 & Cia")))
                .isEqualTo("Contratante: Ana <b>, plano Mensal > 3 & Cia.");

        // Um valor com cara de HTML não muda o caminho: o modelo é que decide, antes de trocar as tags.
        String link = "<a/href=\"https://x\">y</a>";
        assertThat(CamposDoContrato.preencher(modeloTexto, Map.of(Campo.ALUNO_NOME, link)))
                .isEqualTo("Contratante: " + link + ", plano {plano}.");
    }

    @Test
    void sanitizadorPreservaFormatacaoSeguraERemoveScriptsEAtributosPerigosos() {
        String bruto = "<h1 data-align=\"center\" onclick=\"evil()\">Contrato</h1>"
                + "<p data-align=\"right\" style=\"color:red\">Olá <strong>#ALUNO.NOME#</strong> e <em>equipe</em></p>"
                + "<script>alert('xss')</script><style>body{display:none}</style>"
                + "<iframe src=\"https://evil.test\">x</iframe><svg><onload></svg>"
                + "<ul><li>Item <u>1</u> e <s>antigo</s><br>linha 2</li></ul>"
                + "<a href=\"javascript:alert(1)\">link</a><img src=\"x\" onerror=\"alert(1)\"><hr>";

        String limpo = SanitizadorHtmlContrato.sanitizar(bruto);

        assertThat(limpo)
                .contains("<h1 data-align=\"center\">Contrato</h1>")
                .contains("<p data-align=\"right\">Olá <strong>#ALUNO.NOME#</strong> e <em>equipe</em></p>")
                .contains("<ul><li>Item <u>1</u> e <s>antigo</s><br>linha 2</li></ul>")
                .contains("<hr>")
                .doesNotContain("<script")
                .doesNotContain("alert")
                .doesNotContain("<style")
                .doesNotContain("<iframe")
                .doesNotContain("<svg")
                .doesNotContain("<img")
                .doesNotContain("<a ")
                .doesNotContain("onclick")
                .doesNotContain("javascript:");
    }
}
