package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.web.Buscas;

import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * A comparação do Dicionário, a mesma do app ({@code dominio/chaveDoTermo.ts}; casos em {@code chaveDoTermo.casos.json}):
 * sem acento, caixa nem pontuação; no alimento também sem o plural.
 */
public final class ChaveDoTermo {

    public static final String EXERCICIO = "EXERCICIO";
    public static final String ALIMENTO = "ALIMENTO";
    public static final String MOBILIDADE = "MOBILIDADE";
    public static final String MARCADOR = "MARCADOR";

    private ChaveDoTermo() {
    }

    /** O tipo do Dicionário para o que chegou (inclusive o nome da dúvida da importação), ou {@code null} se não é um dos quatro. */
    public static String tipo(String tipo) {
        if (tipo == null) {
            return null;
        }
        String t = tipo.strip();
        for (String valido : new String[] {EXERCICIO, ALIMENTO, MOBILIDADE, MARCADOR}) {
            if (t.startsWith(valido)) {
                return valido;
            }
        }
        return null;
    }

    public static String de(String tipo, String termo) {
        String chave = Buscas.semAcento(termo).replaceAll("[^a-z0-9]+", " ").strip();
        if (!ALIMENTO.equals(tipo)) {
            return chave;
        }
        return Arrays.stream(chave.split(" ")).map(p -> p.length() > 3 && p.endsWith("s") ? p.substring(0, p.length() - 1) : p)
                .collect(Collectors.joining(" "));
    }
}
