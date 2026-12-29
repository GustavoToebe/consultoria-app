package br.com.treinos.api.web;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Padrão de {@code LIKE} a partir do texto digitado: minúsculas, {@code %} e {@code _} escapados (as consultas usam
 * {@code escape '\'}), para a busca não virar curinga. Vazio vira {@code %} (tudo).
 */
public final class Buscas {

    private Buscas() { }

    public static String padrao(String texto) {
        if (texto == null || texto.isBlank()) {
            return "%";
        }
        String limpo = texto.trim().toLowerCase(Locale.ROOT);
        if (limpo.length() > 100) {
            limpo = limpo.substring(0, 100);
        }
        return "%" + limpo.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    /**
     * Texto sem acento, em minúsculas e com espaços simples: o mesmo cálculo do {@code nome_busca} do catálogo
     * ({@code scripts/catalogo/comum.py}). Nulo vira {@code ""}.
     */
    public static String semAcento(String texto) {
        if (texto == null) {
            return "";
        }
        String decomposto = Normalizer.normalize(texto, Normalizer.Form.NFD);
        return decomposto.replaceAll("\\p{Mn}", "").replaceAll("\\s+", " ").trim().toLowerCase(Locale.ROOT);
    }

    /** Letras do português para o {@code translate} das consultas ({@code DE} vira {@code PARA}): o mesmo cálculo de {@link #semAcento}. */
    public static final String DE = "ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ";
    public static final String PARA = "AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn";

    /**
     * Fragmentos de JPQL que, em volta de uma coluna de texto, a deixam sem acento, em minúsculas e com espaços simples
     * (como {@link #semAcento}): {@code SQL_SEM_ACENTO_ANTES + "a.nome" + SQL_SEM_ACENTO_DEPOIS}. Substitui a coluna gerada
     * (que reescreveria a tabela na migration). {@code [[:space:]]} evita a barra invertida dentro do literal.
     * shortcut: sem índice (o LIKE '%x%' não usa btree), lê a tabela da consultoria inteira; trocar por pg_trgm se a lista crescer.
     */
    public static final String SQL_SEM_ACENTO_ANTES = "lower(function('regexp_replace',trim(function('translate',";
    public static final String SQL_SEM_ACENTO_DEPOIS = ",'" + DE + "','" + PARA + "')),'[[:space:]]+',' ','g'))";

    /** Padrão de {@code LIKE} para colunas {@code nome_busca} (já sem acento): o acento digitado é ignorado. */
    public static String padraoSemAcento(String texto) {
        String limpo = semAcento(texto);
        if (limpo.isEmpty()) {
            return "%";
        }
        if (limpo.length() > 100) {
            limpo = limpo.substring(0, 100);
        }
        return "%" + limpo.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }

    /**
     * As palavras de um campo de busca único ("Cidade, objetivo ou nome"): sem acento, separadas por espaço, vírgula ou barra, até
     * seis. Com alguma de três letras ou mais, as menores ("de", "em", a UF) não contam.
     */
    public static List<String> palavras(String texto) {
        List<String> todas = Arrays.stream(semAcento(texto).split("[ ,/]+")).filter(t -> !t.isEmpty()).toList();
        List<String> longas = todas.stream().filter(t -> t.length() > 2).toList();
        return (longas.isEmpty() ? todas : longas).stream().limit(6).toList();
    }

    /** Texto opcional: vazio vira {@code null}, o resto vai sem espaços nas pontas. */
    public static String opcional(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }
}
