package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.TextoDaArte;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * O roteiro de uma base de vídeo (campo {@code roteiro} do material, contrato v1, 6.11): os tempos, em segundos, e o título de
 * cada cena, mais a duração da cena final. Conferido na cópia; o que foge do formato descarta o material.
 */
record RoteiroDeVideo(List<Cena> cenas, double encerramento) {

    record Cena(double inicio, double fim, String titulo) {
    }

    static final int CENAS_MAXIMAS = 10;
    static final int TITULO_MAXIMO = 60;
    static final double DURACAO_MAXIMA = 60;
    private static final double ENCERRAMENTO_PADRAO = 3;

    /** Segundos de gravação: o fim da última cena. */
    double duracao() {
        return cenas.getLast().fim();
    }

    static Optional<RoteiroDeVideo> ler(JsonNode no) {
        JsonNode lista = no.path("cenas");
        JsonNode fecho = no.path("encerramento");
        if (!lista.isArray() || lista.isEmpty() || lista.size() > CENAS_MAXIMAS
                || !(fecho.isMissingNode() || fecho.isNull() || fecho.isNumber())) {
            return Optional.empty();
        }
        double encerramento = fecho.isNumber() ? fecho.asDouble() : ENCERRAMENTO_PADRAO;
        List<Cena> cenas = new ArrayList<>();
        double anterior = 0;
        for (JsonNode c : lista) {
            JsonNode inicio = c.path("inicio");
            JsonNode fim = c.path("fim");
            String titulo = TextoDaArte.limpar(c.path("titulo").asString(""));
            if (!inicio.isNumber() || !fim.isNumber() || inicio.asDouble() < anterior || !(fim.asDouble() > inicio.asDouble())
                    || titulo.isEmpty() || titulo.length() > TITULO_MAXIMO || !FonteDaArte.TEXTO.escreve(titulo)) {
                return Optional.empty();
            }
            anterior = fim.asDouble();
            cenas.add(new Cena(inicio.asDouble(), anterior, titulo));
        }
        if (!(encerramento >= 1 && encerramento <= 8) || !(anterior + encerramento <= DURACAO_MAXIMA)) {
            return Optional.empty();
        }
        return Optional.of(new RoteiroDeVideo(List.copyOf(cenas), encerramento));
    }
}
