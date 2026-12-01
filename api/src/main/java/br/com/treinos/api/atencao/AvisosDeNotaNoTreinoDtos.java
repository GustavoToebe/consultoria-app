package br.com.treinos.api.atencao;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato de {@code GET /notas-de-exercicio/avisos}: só ids, nomes e datas, nunca o texto da nota. */
public final class AvisosDeNotaNoTreinoDtos {

    private AvisosDeNotaNoTreinoDtos() {
    }

    public record Avisos(List<Aviso> avisos) { }

    /** {@code exercicioNome} nulo se o exercício já não está na versão do plano; {@code vistoEm} nulo = o treinador ainda não abriu o treino com a nota (PUT .../notas/visto). */
    public record Aviso(UUID id, UUID alunoId, String alunoNome, String exercicioNome, LocalDate data, Instant criadoEm, Instant vistoEm) { }
}
