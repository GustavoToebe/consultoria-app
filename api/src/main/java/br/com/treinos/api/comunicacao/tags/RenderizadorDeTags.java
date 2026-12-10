package br.com.treinos.api.comunicacao.tags;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Substitui {@code #TAGS#} em textos ou HTML de layouts de comunicação.
 * Para canais HTML ({@link TipoEnvio#EMAIL} e {@link TipoEnvio#IMPRESSAO}), escapa caracteres HTML nos valores substituídos.
 */
public final class RenderizadorDeTags {

    private static final Pattern PADRAO_TAG = Pattern.compile("#([A-Z][A-Z0-9_.]*)#");

    private RenderizadorDeTags() { }

    public static String renderizar(String conteudo, TipoEnvio envio, ContextoDeEnvio ctx) {
        if (conteudo == null || conteudo.isEmpty()) {
            return "";
        }
        boolean escaparHtml = envio == TipoEnvio.EMAIL || envio == TipoEnvio.IMPRESSAO;
        Map<String, CatalogoDeTags.Tag> catalogo = CatalogoDeTags.porCodigo();
        Matcher matcher = PADRAO_TAG.matcher(conteudo);
        var sb = new StringBuilder(conteudo.length());
        while (matcher.find()) {
            String codigo = matcher.group(0);
            CatalogoDeTags.Tag tag = catalogo.get(codigo);
            if (tag == null) {
                matcher.appendReplacement(sb, Matcher.quoteReplacement(codigo));
                continue;
            }
            String valor = valorDaTag(codigo, ctx);
            if (escaparHtml) {
                valor = escaparHtml(valor);
            }
            matcher.appendReplacement(sb, Matcher.quoteReplacement(valor));
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    public static String renderizarSemLinhasVazias(String conteudo, TipoEnvio envio, ContextoDeEnvio ctx) {
        String renderizado = renderizar(conteudo, envio, ctx);
        if (renderizado.isEmpty()) {
            return "";
        }
        String normalizado = renderizado.replace("\r\n", "\n").replace('\r', '\n');
        String[] linhas = normalizado.split("\n", -1);
        var resultado = new ArrayList<String>(linhas.length);
        for (String linha : linhas) {
            if (!linha.isBlank()) {
                resultado.add(linha);
            }
        }
        return String.join("\n", resultado);
    }

    public static List<String> tagsDesconhecidas(String conteudo, TipoLayout tipo) {
        if (conteudo == null || conteudo.isEmpty()) {
            return List.of();
        }
        Map<String, CatalogoDeTags.Tag> catalogo = CatalogoDeTags.porCodigo();
        var desconhecidas = new LinkedHashSet<String>();
        Matcher matcher = PADRAO_TAG.matcher(conteudo);
        while (matcher.find()) {
            String codigo = matcher.group(0);
            CatalogoDeTags.Tag tag = catalogo.get(codigo);
            if (tag == null || (tipo != null && !tag.tipos().contains(tipo))) {
                desconhecidas.add(codigo);
            }
        }
        return List.copyOf(desconhecidas);
    }

    public static String valorDaTag(String codigo, ContextoDeEnvio ctx) {
        if (codigo == null || ctx == null) {
            return "";
        }
        CatalogoDeTags.Tag tag = CatalogoDeTags.porCodigo().get(CatalogoDeTags.normalizarCodigo(codigo));
        if (tag == null) {
            return "";
        }
        String valor = tag.valor().apply(ctx);
        return valor == null ? "" : valor;
    }

    static String escaparHtml(String texto) {
        if (texto == null || texto.isEmpty()) {
            return "";
        }
        var sb = new StringBuilder(texto.length() + 16);
        for (int i = 0; i < texto.length(); i++) {
            char c = texto.charAt(i);
            switch (c) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '"' -> sb.append("&quot;");
                case '\'' -> sb.append("&#39;");
                default -> sb.append(c);
            }
        }
        return sb.toString();
    }
}
