package br.com.treinos.api.atencao;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrato de {@code GET /notas-de-exercicio/avisos}: ids, nomes, datas e, só para quem tem {@code ALUNO_SENSIVEL_LER}, um trecho
 * curto da nota (D7, Gustavo, 07/12); nunca o texto inteiro.
 */
public final class AvisosDeNotaNoTreinoDtos {

    private AvisosDeNotaNoTreinoDtos() {
    }

    public record Avisos(List<Aviso> avisos) { }

    /**
     * {@code exercicioNome} nulo se o exercício já não está na versão do plano; {@code exercicioUid} e {@code sessaoUid} identificam a
     * sessão e o exercício do plano (com {@code alunoId} e {@code data}, acham a linha de {@code GET /alunos/{id}/sessoes-concluidas}); {@code vistoEm} nulo = o treinador ainda não abriu o treino com a nota (PUT .../notas/visto);
     * {@code trecho} até {@value AvisosDeNotaNoTreinoService#TRECHO} caracteres, sem quebra de linha e com "…" se cortou, nulo sem
     * {@code ALUNO_SENSIVEL_LER}. Dado sensível do aluno: fora do {@code toString}.
     */
    public record Aviso(UUID id, UUID alunoId, String alunoNome, String exercicioNome, UUID exercicioUid, UUID sessaoUid,
                        LocalDate data, Instant criadoEm, Instant vistoEm, String trecho) {
        @Override
        public String toString() {
            return "Aviso[id=" + id + "]";
        }
    }
}
