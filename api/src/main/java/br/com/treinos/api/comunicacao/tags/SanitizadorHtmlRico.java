package br.com.treinos.api.comunicacao.tags;

import java.net.URI;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Sanitizador HTML rico em Java puro (sem dependências externas), baseado em whitelist estrita.
 */
public final class SanitizadorHtmlRico {

    private static final Set<String> TAGS_PERMITIDAS = Set.of(
            "p", "br", "strong", "b", "em", "i", "u", "s",
            "h1", "h2", "h3", "ul", "ol", "li", "blockquote", "hr"
    );

    private static final Set<String> TAGS_VAZIAS = Set.of("br", "hr");

    private static final Set<String> TAGS_COM_ALINHAMENTO = Set.of("p", "h1", "h2", "h3");

    private static final Set<String> ALINHAMENTOS_PERMITIDOS = Set.of("left", "center", "right");

    private static final Set<String> TAGS_DESCARTAR_CONTEUDO = Set.of(
            "script", "style", "iframe", "object", "embed", "svg"
    );

    /** Teto de tags abertas ao mesmo tempo; a tag de abertura além dele é descartada (o conteúdo fica), como as fora da lista. */
    static final int PROFUNDIDADE_MAXIMA = 64;

    // Possessivo e parando no próximo '<': sem isso, "<p " repetido sem '>' custa tempo quadrático no find().
    private static final Pattern PADRAO_PARECE_HTML = Pattern.compile(
            "<(?:p|br|strong|b|em|i|u|s|h[1-3]|ul|ol|li|blockquote|hr|a|div|span)(?:\\s[^<>]*+)?/?>",
            Pattern.CASE_INSENSITIVE
    );

    private static final Pattern ENTIDADE_SEGURA = Pattern.compile(
            "^&(?:amp|lt|gt|quot|apos|nbsp|#39|#\\d{1,7}|#x[0-9a-fA-F]{1,6});"
    );

    private SanitizadorHtmlRico() { }

    public static boolean pareceHtml(String texto) {
        return texto != null && !texto.isBlank() && PADRAO_PARECE_HTML.matcher(texto).find();
    }

    public static String sanitizar(String htmlBruto, boolean permitirLinksHttps) {
        if (htmlBruto == null || htmlBruto.isBlank()) {
            return "";
        }

        var saida = new StringBuilder(htmlBruto.length());
        Deque<String> abertas = new ArrayDeque<>();
        int i = 0;
        int n = htmlBruto.length();
        String minusculo = null;
        byte[] semFim = null;

        while (i < n) {
            int lt = htmlBruto.indexOf('<', i);
            if (lt < 0) {
                anexarTextoSeguro(saida, htmlBruto.substring(i));
                break;
            }
            if (lt > i) {
                anexarTextoSeguro(saida, htmlBruto.substring(i, lt));
            }

            // Comentário HTML <!-- ... -->
            if (htmlBruto.startsWith("<!--", lt)) {
                int fimComentario = htmlBruto.indexOf("-->", lt + 4);
                i = fimComentario < 0 ? n : fimComentario + 3;
                continue;
            }

            // Declarações <!DOCTYPE ...> ou <![CDATA[...]]>
            if (lt + 1 < n && (htmlBruto.charAt(lt + 1) == '!' || htmlBruto.charAt(lt + 1) == '?')) {
                int fimDecl = htmlBruto.indexOf('>', lt + 2);
                i = fimDecl < 0 ? n : fimDecl + 1;
                continue;
            }

            if (semFim == null) {
                semFim = new byte[n];
            }
            int fimTag = encontrarFimDaTag(htmlBruto, lt, semFim);
            if (fimTag < 0) {
                // '<' solto sem fechamento: trata como texto escapado
                saida.append("&lt;");
                i = lt + 1;
                continue;
            }

            String miolo = htmlBruto.substring(lt + 1, fimTag).strip();
            i = fimTag + 1;
            if (miolo.isEmpty()) {
                continue;
            }

            boolean fechamento = miolo.charAt(0) == '/';
            String resto = fechamento ? miolo.substring(1).strip() : miolo;
            if (resto.isEmpty()) {
                continue;
            }

            boolean autoFechamento = !fechamento && resto.endsWith("/");
            if (autoFechamento) {
                resto = resto.substring(0, resto.length() - 1).strip();
            }

            int fimNome = 0;
            while (fimNome < resto.length() && ehCharNomeTag(resto.charAt(fimNome))) {
                fimNome++;
            }
            if (fimNome == 0) {
                continue;
            }

            String nomeTag = resto.substring(0, fimNome).toLowerCase(Locale.ROOT);
            String atributosBrutos = resto.substring(fimNome);

            // Descarta conteúdo completo de tags perigosas (script, style, iframe, object, embed, svg)
            if (!fechamento && TAGS_DESCARTAR_CONTEUDO.contains(nomeTag)) {
                if (!autoFechamento) {
                    if (minusculo == null) {
                        minusculo = minusculasAscii(htmlBruto);
                    }
                    i = pularAteFechamento(htmlBruto, minusculo, i, nomeTag);
                }
                continue;
            }
            if (fechamento && TAGS_DESCARTAR_CONTEUDO.contains(nomeTag)) {
                continue;
            }

            if (fechamento) {
                if (!TAGS_VAZIAS.contains(nomeTag) && (TAGS_PERMITIDAS.contains(nomeTag) || "a".equals(nomeTag))) {
                    fecharTagNaPilha(saida, abertas, nomeTag);
                }
                continue;
            }

            if (TAGS_VAZIAS.contains(nomeTag)) {
                saida.append('<').append(nomeTag).append('>');
                continue;
            }

            if ("a".equals(nomeTag)) {
                if (!permitirLinksHttps || abertas.size() >= PROFUNDIDADE_MAXIMA) {
                    continue;
                }
                Map<String, String> attrs = extrairAtributos(atributosBrutos);
                String href = sanitizarHrefHttps(attrs.get("href"));
                if (href == null) {
                    continue;
                }
                saida.append("<a href=\"")
                        .append(RenderizadorDeTags.escaparHtml(href))
                        .append("\" rel=\"noopener noreferrer\">");
                abertas.push("a");
                continue;
            }

            if (TAGS_PERMITIDAS.contains(nomeTag) && (autoFechamento || abertas.size() < PROFUNDIDADE_MAXIMA)) {
                saida.append('<').append(nomeTag);
                if (TAGS_COM_ALINHAMENTO.contains(nomeTag)) {
                    Map<String, String> attrs = extrairAtributos(atributosBrutos);
                    String align = attrs.get("data-align");
                    if (align != null) {
                        String normalizado = align.strip().toLowerCase(Locale.ROOT);
                        if (ALINHAMENTOS_PERMITIDOS.contains(normalizado)) {
                            saida.append(" data-align=\"").append(normalizado).append('"');
                        }
                    }
                }
                saida.append('>');
                if (!autoFechamento) {
                    abertas.push(nomeTag);
                } else {
                    saida.append("</").append(nomeTag).append('>');
                }
            }
        }

        while (!abertas.isEmpty()) {
            saida.append("</").append(abertas.pop()).append('>');
        }

        return saida.toString().strip();
    }

    private static void fecharTagNaPilha(StringBuilder saida, Deque<String> abertas, String nomeTag) {
        if (!abertas.contains(nomeTag)) {
            return;
        }
        while (!abertas.isEmpty()) {
            String topo = abertas.pop();
            saida.append("</").append(topo).append('>');
            if (topo.equals(nomeTag)) {
                return;
            }
        }
    }

    /**
     * Posição do '>' que fecha a tag (fora de aspas) ou -1. {@code semFim} guarda, por posição, os estados de aspas a partir dos
     * quais uma busca anterior já chegou ao fim sem achar o '>': a continuação é a mesma, então a busca para ali. Cada par
     * (posição, estado) é percorrido no máximo uma vez, o que mantém linear um texto com milhares de '<' sem fechamento.
     */
    private static int encontrarFimDaTag(String html, int inicioLt, byte[] semFim) {
        char aspa = 0;
        int i = inicioLt + 1;
        for (; i < html.length(); i++) {
            if ((semFim[i] & estadoDaAspa(aspa)) != 0) {
                break;
            }
            char c = html.charAt(i);
            if (aspa != 0) {
                if (c == aspa) {
                    aspa = 0;
                }
            } else {
                if (c == '"' || c == '\'') {
                    aspa = c;
                } else if (c == '>') {
                    return i;
                }
            }
        }
        // Falhou: refaz o trecho percorrido marcando cada (posição, estado) como sem fim.
        aspa = 0;
        for (int j = inicioLt + 1; j < i; j++) {
            semFim[j] = (byte) (semFim[j] | estadoDaAspa(aspa));
            char c = html.charAt(j);
            if (aspa != 0) {
                if (c == aspa) {
                    aspa = 0;
                }
            } else if (c == '"' || c == '\'') {
                aspa = c;
            }
        }
        return -1;
    }

    private static byte estadoDaAspa(char aspa) {
        return aspa == 0 ? (byte) 1 : aspa == '\'' ? (byte) 2 : (byte) 4;
    }

    /** Minúsculas só em A-Z: mantém o comprimento (toLowerCase pode crescer, ex.: 'İ'), então os índices batem com o original. */
    private static String minusculasAscii(String texto) {
        char[] cs = texto.toCharArray();
        for (int k = 0; k < cs.length; k++) {
            if (cs[k] >= 'A' && cs[k] <= 'Z') {
                cs[k] = (char) (cs[k] + ('a' - 'A'));
            }
        }
        return new String(cs);
    }

    private static int pularAteFechamento(String html, String lower, int inicio, String nomeTag) {
        String alvo = "</" + nomeTag;
        int pos = inicio;
        while (pos < html.length()) {
            int idx = lower.indexOf(alvo, pos);
            if (idx < 0) {
                return html.length();
            }
            int apos = idx + alvo.length();
            if (apos < html.length()) {
                char proximo = html.charAt(apos);
                if (proximo == '>' || Character.isWhitespace(proximo) || proximo == '/') {
                    int fim = html.indexOf('>', apos);
                    return fim < 0 ? html.length() : fim + 1;
                }
            }
            pos = apos;
        }
        return html.length();
    }

    private static boolean ehCharNomeTag(char c) {
        return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9');
    }

    private static boolean ehCharNomeAtributo(char c) {
        return ehCharNomeTag(c) || c == '-' || c == '_' || c == ':';
    }

    private static Map<String, String> extrairAtributos(String bruto) {
        Map<String, String> attrs = new LinkedHashMap<>();
        int i = 0;
        int n = bruto.length();
        while (i < n) {
            while (i < n && Character.isWhitespace(bruto.charAt(i))) {
                i++;
            }
            if (i >= n) {
                break;
            }
            int inicioNome = i;
            while (i < n && ehCharNomeAtributo(bruto.charAt(i))) {
                i++;
            }
            if (i == inicioNome) {
                i++;
                continue;
            }
            String nome = bruto.substring(inicioNome, i).toLowerCase(Locale.ROOT);
            while (i < n && Character.isWhitespace(bruto.charAt(i))) {
                i++;
            }
            String valor = "";
            if (i < n && bruto.charAt(i) == '=') {
                i++;
                while (i < n && Character.isWhitespace(bruto.charAt(i))) {
                    i++;
                }
                if (i < n && (bruto.charAt(i) == '"' || bruto.charAt(i) == '\'')) {
                    char aspa = bruto.charAt(i++);
                    int inicioVal = i;
                    while (i < n && bruto.charAt(i) != aspa) {
                        i++;
                    }
                    valor = bruto.substring(inicioVal, i);
                    if (i < n) {
                        i++;
                    }
                } else {
                    int inicioVal = i;
                    while (i < n && !Character.isWhitespace(bruto.charAt(i))) {
                        i++;
                    }
                    valor = bruto.substring(inicioVal, i);
                }
            }
            if (!nome.startsWith("on")) {
                attrs.putIfAbsent(nome, decodificarEntidadesBasicas(valor));
            }
        }
        return attrs;
    }

    private static String sanitizarHrefHttps(String hrefBruto) {
        if (hrefBruto == null) {
            return null;
        }
        String limpo = hrefBruto.strip();
        if (limpo.isEmpty()) {
            return null;
        }
        for (int i = 0; i < limpo.length(); i++) {
            char c = limpo.charAt(i);
            if (c <= 0x1F || c == 0x7F) {
                return null;
            }
        }
        String lower = limpo.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("https://")) {
            return null;
        }
        if (lower.startsWith("javascript:") || lower.startsWith("data:")) {
            return null;
        }
        try {
            URI uri = URI.create(limpo);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank()) {
                return null;
            }
            return limpo;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String decodificarEntidadesBasicas(String valor) {
        if (valor == null || !valor.contains("&")) {
            return valor;
        }
        return valor
                .replace("&amp;", "&")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&apos;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">");
    }

    private static void anexarTextoSeguro(StringBuilder saida, String texto) {
        int i = 0;
        int n = texto.length();
        while (i < n) {
            char c = texto.charAt(i);
            if (c == '<') {
                saida.append("&lt;");
                i++;
            } else if (c == '>') {
                saida.append("&gt;");
                i++;
            } else if (c == '&') {
                var m = ENTIDADE_SEGURA.matcher(texto.substring(i, Math.min(n, i + 16)));
                if (m.find()) {
                    saida.append(m.group());
                    i += m.group().length();
                } else {
                    saida.append("&amp;");
                    i++;
                }
            } else {
                saida.append(c);
                i++;
            }
        }
    }
}
