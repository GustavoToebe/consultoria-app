package br.com.treinos.api.comunicacao.tags;

import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeout;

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

    // ---- Entrada patológica: tem de terminar rápido (o custo era quadrático) e sair segura ----

    @Test
    void muitosMenorQueSemFechamentoViramTextoEscapadoRapido() {
        String saida = assertTimeout(LIMITE, () -> SanitizadorHtmlRico.sanitizar("<".repeat(200_000), false));
        assertThat(saida).isEqualTo("&lt;".repeat(200_000));

        String comP = assertTimeout(LIMITE, () -> SanitizadorHtmlRico.sanitizar("<p".repeat(100_000), false));
        assertThat(comP).isEqualTo("&lt;p".repeat(100_000));
    }

    @Test
    void fechamentoSoDentroDeAspasNaoFicaQuadratico() {
        String saida = assertTimeout(LIMITE, () -> SanitizadorHtmlRico.sanitizar("<".repeat(200_000) + "\">", false));
        assertThat(saida).isEqualTo("&lt;".repeat(200_000) + "\"&gt;");

        String aspasSimples = assertTimeout(LIMITE, () -> SanitizadorHtmlRico.sanitizar("<p '".repeat(60_000), true));
        assertThat(aspasSimples).doesNotContain("<");
    }

    @Test
    void muitasTagsDescartadasNaoRecalculamOTextoInteiro() {
        String saida = assertTimeout(LIMITE, () ->
                SanitizadorHtmlRico.sanitizar("<SCRIPT>alert(1)</script>".repeat(20_000) + "<p>fim</p>", false));
        assertThat(saida).isEqualTo("<p>fim</p>");
    }

    @Test
    void pilhaDeTagsAbertasParaEm64() {
        String saida = SanitizadorHtmlRico.sanitizar("<b>".repeat(100) + "texto" + "</b>".repeat(100), false);
        assertThat(saida).isEqualTo("<b>".repeat(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA) + "texto"
                + "</b>".repeat(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA));

        String links = SanitizadorHtmlRico.sanitizar("<a href=\"https://exemplo.app\">x".repeat(100), true);
        assertThat(links.split("<a ", -1)).hasSize(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA + 1);
        assertThat(links.split("</a>", -1)).hasSize(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA + 1);

        String fundo = assertTimeout(LIMITE, () ->
                SanitizadorHtmlRico.sanitizar("<p>".repeat(100_000) + "</b>".repeat(100_000), false));
        assertThat(fundo).isEqualTo("<p>".repeat(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA)
                + "</p>".repeat(SanitizadorHtmlRico.PROFUNDIDADE_MAXIMA));
    }

    @Test
    void pareceHtmlNaoFicaQuadraticoEMantemOsCasosComuns() {
        boolean parece = assertTimeout(LIMITE, () -> SanitizadorHtmlRico.pareceHtml("<p ".repeat(70_000)));
        assertThat(parece).isFalse();
        assertThat(SanitizadorHtmlRico.pareceHtml("Texto <p class=\"x\">com atributo</p>")).isTrue();
        assertThat(SanitizadorHtmlRico.pareceHtml("Linha<br />Linha")).isTrue();
    }

    private static final Duration LIMITE = Duration.ofSeconds(3);
}
