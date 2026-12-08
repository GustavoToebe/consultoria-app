package br.com.treinos.api.comunicacao.tags;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SanitizadorHtmlRicoTest {

    @Test
    void pareceHtmlReconheceTagsEIgnoraTextoSimples() {
        assertThat(SanitizadorHtmlRico.pareceHtml("<p>Contrato</p>")).isTrue();
        assertThat(SanitizadorHtmlRico.pareceHtml("Linha 1<br>Linha 2")).isTrue();
        assertThat(SanitizadorHtmlRico.pareceHtml("Texto puro com 2 < 3 e 4 > 1")).isFalse();
        assertThat(SanitizadorHtmlRico.pareceHtml(null)).isFalse();
        assertThat(SanitizadorHtmlRico.pareceHtml("   ")).isFalse();
    }

    @Test
    void preservaTagsDaWhitelistEAlinhamentoValido() {
        String entrada = """
                <h1 data-align="CENTER" class="foo" onclick="alert(1)">Título</h1>
                <p data-align="right" style="color:red">Texto <strong>negrito</strong>, <em>itálico</em>, <u>sublinhado</u> e <s>tachado</s>.<br/>Quebra</p>
                <ul><li>Item 1</li><li>Item 2</li></ul>
                <ol><li>Primeiro</li></ol>
                <blockquote>Citação</blockquote>
                <hr/>
                <p data-align="justify">Alinhamento inválido</p>
                """;

        String saida = SanitizadorHtmlRico.sanitizar(entrada, false);

        assertThat(saida).contains("<h1 data-align=\"center\">Título</h1>");
        assertThat(saida).contains("<p data-align=\"right\">Texto <strong>negrito</strong>, <em>itálico</em>, <u>sublinhado</u> e <s>tachado</s>.<br>Quebra</p>");
        assertThat(saida).contains("<ul><li>Item 1</li><li>Item 2</li></ul>");
        assertThat(saida).contains("<ol><li>Primeiro</li></ol>");
        assertThat(saida).contains("<blockquote>Citação</blockquote>");
        assertThat(saida).contains("<hr>");
        assertThat(saida).contains("<p>Alinhamento inválido</p>");
        assertThat(saida).doesNotContain("onclick", "style=", "class=", "justify");
    }

    @Test
    void removeTagsPerigosasESeuConteudo() {
        String entrada = """
                <p>Antes</p>
                <script>alert('xss'); var x = "</p>";</script>
                <style>body { display: none; }</style>
                <iframe src="https://evil.example">conteudo iframe</iframe>
                <object data="x">obj</object>
                <embed src="x"/>
                <svg onload="alert(1)"><circle r="10"/></svg>
                <img src="x" onerror="alert(1)"/>
                <!-- comentario secreto -->
                <p>Depois</p>
                """;

        String saida = SanitizadorHtmlRico.sanitizar(entrada, true);

        assertThat(saida).isEqualTo("<p>Antes</p>\n\n\n\n\n\n\n\n\n<p>Depois</p>");
        assertThat(saida).doesNotContain("script", "alert", "style", "display", "iframe", "object", "embed", "svg", "img", "onerror", "comentario");
    }

    @Test
    void linksHttpsSaoControladosPorFlagEForcamRelSeguro() {
        String entrada = """
                <p><a href="https://overtraining.app/termos" onclick="x()">Termos</a>
                <a href="http://inseguro.app">HTTP</a>
                <a href="javascript:alert(1)">JS</a>
                <a href="data:text/html,<script>alert(1)</script>">Data</a></p>
                """;

        String comLinks = SanitizadorHtmlRico.sanitizar(entrada, true);
        assertThat(comLinks).contains("<a href=\"https://overtraining.app/termos\" rel=\"noopener noreferrer\">Termos</a>");
        assertThat(comLinks).contains("HTTP");
        assertThat(comLinks).doesNotContain("http://inseguro.app", "javascript:", "data:", "onclick");

        String semLinks = SanitizadorHtmlRico.sanitizar(entrada, false);
        assertThat(semLinks).doesNotContain("<a ", "href=");
        assertThat(semLinks).contains("Termos");
    }

    @Test
    void fechaTagsNaoFechadasEIgnoraFechamentosSoltos() {
        String entrada = "<p><strong>Negrito sem fechar</span>";
        String saida = SanitizadorHtmlRico.sanitizar(entrada, false);

        assertThat(saida).isEqualTo("<p><strong>Negrito sem fechar</strong></p>");
    }

    @Test
    void bloqueiaBypassDeXssPorTagsAninhadas() {
        String scriptAninhado = "<p><scr<x>ipt>alert(1)</scr<x>ipt></p>";
        String imgAninhada = "<p><i<x>mg src=x onerror=alert(1)></p>";

        String saidaScript = SanitizadorHtmlRico.sanitizar(scriptAninhado, false);
        String saidaImg = SanitizadorHtmlRico.sanitizar(imgAninhada, false);

        assertThat(saidaScript).doesNotContain("<script").doesNotContain("</script>");
        assertThat(saidaImg).doesNotContain("<img").contains("&gt;");
    }
}
