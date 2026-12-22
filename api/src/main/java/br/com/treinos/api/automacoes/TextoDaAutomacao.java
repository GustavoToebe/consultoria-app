package br.com.treinos.api.automacoes;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * O texto de uma regra (regra pura; o app repete na prévia). Marcadores: {@code {primeiro_nome}}, {@code {consultoria}} e, só em
 * "sem treino", {@code {dias}}. Sem outro marcador, chave solta nem HTML.
 */
final class TextoDaAutomacao {

    static final int MAXIMO = 500;

    private static final Pattern MARCADOR = Pattern.compile("\\{(primeiro_nome|consultoria|dias)\\}");

    private TextoDaAutomacao() {
    }

    /** O problema do modelo (mensagem fixa, nunca repete o texto) ou {@code null}. Recebe o texto já aparado. */
    static String problema(String texto, Evento evento) {
        if (texto == null || texto.isBlank()) {
            return "Escreva a mensagem.";
        }
        if (texto.length() > MAXIMO) {
            return "Use até " + MAXIMO + " caracteres.";
        }
        if (texto.indexOf('<') >= 0 || texto.indexOf('>') >= 0) {
            return "Não use < nem >.";
        }
        if (evento != Evento.SEM_TREINO && texto.contains("{dias}")) {
            return "{dias} só vale para quem está sem treinar.";
        }
        String resto = MARCADOR.matcher(texto).replaceAll("");
        if (resto.indexOf('{') >= 0 || resto.indexOf('}') >= 0) {
            return "Use só {primeiro_nome}, {consultoria} e {dias}.";
        }
        return null;
    }

    /** Troca os marcadores numa passada só (nome com "{dias}" ou "$" não é trocado de novo). */
    static String montar(String modelo, String nomeDoAluno, String consultoria, Integer dias) {
        String primeiro = nomeDoAluno == null || nomeDoAluno.isBlank() ? "" : nomeDoAluno.strip().split("\\s+", 2)[0];
        return MARCADOR.matcher(modelo).replaceAll(m -> Matcher.quoteReplacement(switch (m.group(1)) {
            case "primeiro_nome" -> primeiro;
            case "consultoria" -> consultoria == null ? "" : consultoria.strip();
            default -> dias == null ? "" : dias.toString();
        }));
    }
}
