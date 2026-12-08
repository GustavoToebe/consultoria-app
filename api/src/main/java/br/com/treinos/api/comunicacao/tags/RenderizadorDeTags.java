// STUB TEMPORARIO - DESCARTAR NO MERGE EM FAVOR DE feat/api-base-tags
package br.com.treinos.api.comunicacao.tags;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class RenderizadorDeTags {

    private static final Pattern TAG = Pattern.compile("#[A-Z0-9_]+(?:\\.[A-Z0-9_]+)+#");

    private RenderizadorDeTags() {
    }

    public static String renderizar(String conteudo, TipoEnvio envio, ContextoDeEnvio ctx) {
        if (conteudo == null) {
            return "";
        }
        String resultado = conteudo;
        for (var e : ctx.valores().entrySet()) {
            resultado = resultado.replace(e.getKey(), e.getValue() == null ? "" : e.getValue());
        }
        return resultado;
    }

    public static List<String> tagsDesconhecidas(String conteudo, TipoLayout tipo) {
        if (conteudo == null || conteudo.isEmpty()) {
            return List.of();
        }
        Set<String> permitidas = CatalogoDeTags.tagsDo(tipo).stream().map(CatalogoDeTags.Tag::codigo).collect(Collectors.toSet());
        List<String> desconhecidas = new ArrayList<>();
        Matcher m = TAG.matcher(conteudo);
        while (m.find()) {
            String encontrada = m.group();
            if (!permitidas.contains(encontrada) && !desconhecidas.contains(encontrada)) {
                desconhecidas.add(encontrada);
            }
        }
        return desconhecidas;
    }

    public static String valorDaTag(String codigo, ContextoDeEnvio ctx) {
        if (codigo == null || ctx == null || ctx.valores() == null) {
            return "";
        }
        return ctx.valores().getOrDefault(codigo, "");
    }
}
