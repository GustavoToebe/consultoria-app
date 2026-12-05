package br.com.treinos.api.reengajamento;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * O texto do push de reengajamento (regra pura, sem banco; o app repete a mesma regra na prévia). Marcadores aceitos:
 * {@code {primeiro_nome}} (primeira palavra do nome do aluno) e {@code {consultoria}} (nome da consultoria). Até
 * {@value #MAXIMO} caracteres no modelo, sem chave solta, marcador desconhecido nem HTML.
 */
public final class TextoDoReengajamento {

    public static final int MAXIMO = 300;
    /** Teto do corpo já montado (nome e consultoria longos): o Expo aceita payload de até 4 KiB, e o aparelho corta o que passa disso. */
    public static final int MAXIMO_DO_CORPO = 300;
    public static final String PADRAO = "Oi, {primeiro_nome}! Faz alguns dias que você não registra um treino. "
            + "Que tal voltar hoje? Seu treino na {consultoria} está esperando.";

    private static final Pattern MARCADOR = Pattern.compile("\\{(primeiro_nome|consultoria)\\}");

    private TextoDoReengajamento() { }

    /** O problema do modelo (mensagem fixa, nunca repete o texto) ou {@code null} se é válido. Recebe o texto já aparado. */
    public static String problema(String texto) {
        if (texto == null || texto.isBlank()) {
            return "Escreva a mensagem.";
        }
        if (texto.length() > MAXIMO) {
            return "Use até " + MAXIMO + " caracteres.";
        }
        if (texto.indexOf('<') >= 0 || texto.indexOf('>') >= 0) {
            return "Não use < nem >.";
        }
        String semMarcadores = MARCADOR.matcher(texto).replaceAll("");
        if (semMarcadores.indexOf('{') >= 0 || semMarcadores.indexOf('}') >= 0) {
            return "Use só {primeiro_nome} e {consultoria}.";
        }
        return null;
    }

    /** Troca os marcadores numa passada só (o nome que traz "{consultoria}" ou "$" não é trocado de novo). */
    public static String montar(String texto, String nomeDoAluno, String nomeDaConsultoria) {
        String primeiro = nomeDoAluno == null || nomeDoAluno.isBlank() ? "" : nomeDoAluno.strip().split("\\s+", 2)[0];
        String consultoria = nomeDaConsultoria == null ? "" : nomeDaConsultoria.strip();
        String corpo = MARCADOR.matcher(texto).replaceAll(m ->
                Matcher.quoteReplacement("primeiro_nome".equals(m.group(1)) ? primeiro : consultoria));
        return cortar(corpo);
    }

    /** Corta em {@value #MAXIMO_DO_CORPO} caracteres (por ponto de código, sem partir emoji) e termina em reticências. */
    static String cortar(String corpo) {
        if (corpo.codePointCount(0, corpo.length()) <= MAXIMO_DO_CORPO) {
            return corpo;
        }
        return corpo.substring(0, corpo.offsetByCodePoints(0, MAXIMO_DO_CORPO - 1)).stripTrailing() + "…";
    }
}
