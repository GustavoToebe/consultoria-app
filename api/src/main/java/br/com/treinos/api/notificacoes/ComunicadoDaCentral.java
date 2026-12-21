package br.com.treinos.api.notificacoes;

import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Um comunicado do retrato da Central (contrato v1, seção 6.10), já revalidado aqui: a Central garante o formato, mas o app confere
 * de novo antes de gravar (corpo sem HTML e só {@code https}, destino só rota interna). Item fora da regra é descartado inteiro, sem
 * o texto em log. Regra pura, sem banco.
 */
record ComunicadoDaCentral(UUID id, String titulo, String resumo, String corpo, String publico, boolean urgente, Instant publicarEm,
                           Instant expiraEm, String destino) {

    /** O mesmo padrão da Central e do {@code ck_comunicado_destino}: começa em {@code /}, sem {@code //}, esquema nem host. */
    static final Pattern DESTINO = Pattern.compile("^/([A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*)?(\\?[A-Za-z0-9_=&.-]*)?$");
    private static final Pattern HTML = Pattern.compile("<[/!?A-Za-z]");
    /** Alvo de link ou imagem em linha: {@code [texto](alvo)} e {@code ![alt](alvo)}. */
    private static final Pattern ALVO = Pattern.compile("]\\(\\s*([^)\\s]*)");
    /** Alvo de link por referência: {@code [id]: alvo}, também dentro de citação ({@code >}) ou lista ({@code - * +}) e com recuo. */
    private static final Pattern REFERENCIA = Pattern.compile("(?m)^[\\s>*+-]*\\[[^\\]]+]:\\s*(\\S*)");
    private static final Set<String> PUBLICOS = Set.of("TREINADOR", "ALUNO", "TODOS");

    static final int MAXIMO_TITULO = 120;
    static final int MAXIMO_RESUMO = 280;
    static final int MAXIMO_CORPO = 8000;

    /** Vazio quando o item foge do contrato. */
    static Optional<ComunicadoDaCentral> de(JsonNode item) {
        try {
            UUID id = UUID.fromString(texto(item, "id"));
            String titulo = texto(item, "titulo");
            String resumo = texto(item, "resumo");
            String corpo = texto(item, "corpo");
            String publico = texto(item, "publico");
            Instant publicarEm = Instant.parse(texto(item, "publicarEm"));
            Instant expiraEm = item.path("expiraEm").isNull() || item.path("expiraEm").isMissingNode() ? null
                    : Instant.parse(texto(item, "expiraEm"));
            String destino = item.path("destino").isNull() || item.path("destino").isMissingNode() ? null : texto(item, "destino");
            if (!item.path("urgente").isBoolean()) {
                return Optional.empty();
            }
            boolean urgente = item.path("urgente").asBoolean();
            if (!cabe(titulo, MAXIMO_TITULO) || !cabe(resumo, MAXIMO_RESUMO) || !cabe(corpo, MAXIMO_CORPO) || !PUBLICOS.contains(publico)
                    || !corpoValido(corpo) || (destino != null && !destinoValido(destino))
                    || (expiraEm != null && !expiraEm.isAfter(publicarEm))) {
                return Optional.empty();
            }
            return Optional.of(new ComunicadoDaCentral(id, titulo, resumo, corpo, publico, urgente, publicarEm, expiraEm, destino));
        } catch (IllegalArgumentException | DateTimeParseException | NullPointerException e) {
            return Optional.empty();
        }
    }

    static boolean destinoValido(String destino) {
        return destino != null && destino.length() <= 200 && DESTINO.matcher(destino).matches();
    }

    /** Sem HTML (nenhum {@code <} seguido de letra, {@code /}, {@code !} ou {@code ?}) e com links e imagens só {@code https://}. */
    static boolean corpoValido(String corpo) {
        if (HTML.matcher(corpo).find()) {
            return false;
        }
        return alvosSoHttps(ALVO.matcher(corpo)) && alvosSoHttps(REFERENCIA.matcher(corpo));
    }

    private static boolean alvosSoHttps(Matcher m) {
        while (m.find()) {
            if (!m.group(1).startsWith("https://")) {
                return false;
            }
        }
        return true;
    }

    private static boolean cabe(String valor, int maximo) {
        return !valor.isBlank() && valor.codePointCount(0, valor.length()) <= maximo;
    }

    private static String texto(JsonNode item, String campo) {
        JsonNode no = item.path(campo);
        if (!no.isString()) {
            throw new IllegalArgumentException("campo fora do contrato");
        }
        return no.asString();
    }
}
