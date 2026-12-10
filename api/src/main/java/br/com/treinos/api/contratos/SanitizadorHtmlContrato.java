package br.com.treinos.api.contratos;

import br.com.treinos.api.comunicacao.tags.SanitizadorHtmlRico;

/**
 * Delega a detecção e sanitização de HTML rico de contratos para {@link SanitizadorHtmlRico} (parser caractere a caractere em
 * whitelist estrita, sem links externos). Mantém o escape HTML auxiliar para interpolação de valores em contratos.
 */
final class SanitizadorHtmlContrato {

    private SanitizadorHtmlContrato() { }

    static boolean pareceHtml(String texto) {
        return SanitizadorHtmlRico.pareceHtml(texto);
    }

    static String sanitizar(String htmlBruto) {
        if (htmlBruto == null) {
            return "";
        }
        return TextoDoContrato.normalizar(SanitizadorHtmlRico.sanitizar(TextoDoContrato.normalizar(htmlBruto), false)).strip();
    }

    static String escaparHtml(String texto) {
        if (texto == null || texto.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder(texto.length() + 16);
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            switch (c) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '"' -> sb.append("&quot;");
                case '\'' -> sb.append("&#x27;");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }
}
