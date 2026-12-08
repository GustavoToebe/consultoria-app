// STUB TEMPORARIO - DESCARTAR NO MERGE EM FAVOR DE feat/api-base-tags
package br.com.treinos.api.comunicacao.tags;

public final class SanitizadorHtmlRico {

    private SanitizadorHtmlRico() {
    }

    public static String sanitizar(String htmlBruto, boolean permitirLinksHttps) {
        return htmlBruto == null ? "" : htmlBruto.trim();
    }
}
