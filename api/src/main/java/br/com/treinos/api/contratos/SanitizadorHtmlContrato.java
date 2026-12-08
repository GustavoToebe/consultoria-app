package br.com.treinos.api.contratos;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Sanitizador local de HTML rico para modelos e textos de contrato (whitelist estrita, sem dependências externas).
 * Aceita apenas marcação de documento ({@code p, br, strong, b, em, i, u, s, h1, h2, h3, ul, ol, li, blockquote, hr}) e o atributo
 * opcional {@code data-align="left|center|right"} em parágrafos e títulos. Remove scripts, estilos, iframes, SVGs, imagens, links e
 * qualquer evento {@code on*}.
 */
final class SanitizadorHtmlContrato {

    private static final Set<String> PERMITIDAS = Set.of(
            "p", "br", "strong", "b", "em", "i", "u", "s", "h1", "h2", "h3", "ul", "ol", "li", "blockquote", "hr");
    private static final Set<String> VAZIAS = Set.of("br", "hr");
    private static final Set<String> COM_ALINHAMENTO = Set.of("p", "h1", "h2", "h3");
    private static final Set<String> ALINHAMENTOS = Set.of("left", "center", "right");

    private static final Pattern DETECTOR_HTML = Pattern.compile(
            "<\\s*/?\\s*(p|br|strong|b|em|i|u|s|h[1-6]|ul|ol|li|blockquote|hr|div|span|script|style|iframe|object|embed|svg|img|a)\\b[^>]*>",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern BLOCOS_PERIGOSOS = Pattern.compile(
            "(?is)<\\s*(script|style|iframe|object|embed|svg)\\b[^>]*>.*?<\\s*/\\s*\\1\\s*>");
    private static final Pattern COMENTARIOS = Pattern.compile("(?s)<!--.*?-->");
    private static final Pattern TAG = Pattern.compile("(?s)<\\s*(/?)\\s*([A-Za-z][A-Za-z0-9]*)([^>]*)>");
    private static final Pattern DATA_ALIGN = Pattern.compile(
            "(?i)\\bdata-align\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')");

    private SanitizadorHtmlContrato() { }

    static boolean pareceHtml(String texto) {
        return texto != null && DETECTOR_HTML.matcher(texto).find();
    }

    static String sanitizar(String htmlBruto) {
        if (htmlBruto == null) {
            return "";
        }
        String limpo = TextoDoContrato.normalizar(htmlBruto);
        limpo = COMENTARIOS.matcher(limpo).replaceAll("");
        limpo = BLOCOS_PERIGOSOS.matcher(limpo).replaceAll("");

        Matcher m = TAG.matcher(limpo);
        StringBuilder saida = new StringBuilder(limpo.length());
        while (m.find()) {
            boolean fechamento = "/".equals(m.group(1));
            String nome = m.group(2).toLowerCase(Locale.ROOT);
            String atributos = m.group(3);
            String substituicao = "";
            if (PERMITIDAS.contains(nome)) {
                if (VAZIAS.contains(nome)) {
                    substituicao = fechamento ? "" : "<" + nome + ">";
                } else if (fechamento) {
                    substituicao = "</" + nome + ">";
                } else {
                    String align = extrairAlinhamento(nome, atributos);
                    substituicao = align == null ? "<" + nome + ">" : "<" + nome + " data-align=\"" + align + "\">";
                }
            }
            m.appendReplacement(saida, Matcher.quoteReplacement(substituicao));
        }
        m.appendTail(saida);
        return TextoDoContrato.normalizar(saida.toString()).strip();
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

    private static String extrairAlinhamento(String tag, String atributos) {
        if (!COM_ALINHAMENTO.contains(tag) || atributos == null || atributos.isBlank()) {
            return null;
        }
        Matcher m = DATA_ALIGN.matcher(atributos);
        if (!m.find()) {
            return null;
        }
        String valor = (m.group(1) != null ? m.group(1) : m.group(2));
        if (valor == null) {
            return null;
        }
        String normalizado = valor.strip().toLowerCase(Locale.ROOT);
        return ALINHAMENTOS.contains(normalizado) ? normalizado : null;
    }
}
