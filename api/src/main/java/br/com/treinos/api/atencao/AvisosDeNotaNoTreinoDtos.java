package br.com.treinos.api.atencao;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrato de {@code GET /notas-de-exercicio/avisos}: ids, nomes, datas e, só para quem tem {@code ALUNO_SENSIVEL_LER}, um trecho
 * curto da nota (D7, Gustavo, 07/12) e, desde o bloco 14 (21/12, plano notas-para-ver), o texto inteiro dela (até 300 caracteres), que o
 * modal "Notas para ver" mostra e a busca de dor lê; reverte o "nunca o texto inteiro" do D7, a confirmar pelo Gustavo.
 */
public final class AvisosDeNotaNoTreinoDtos {

    private AvisosDeNotaNoTreinoDtos() {
    }

    public record Avisos(List<Aviso> avisos) { }

    /** Corpo de {@code POST /notas-de-exercicio/avisos/vistas}: os avisos da lista na tela (até {@value MarcarVistas#MAXIMO}). */
    public record MarcarVistas(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(min = 1, max = MarcarVistas.MAXIMO)
                               List<@jakarta.validation.constraints.NotNull UUID> ids) {
        public static final int MAXIMO = 100;
    }

    /** Quantos avisos passaram a vistos agora (os que já estavam vistos não contam). */
    public record Marcadas(int marcadas) { }

    /**
     * {@code exercicioNome} nulo se o exercício já não está na versão do plano; {@code exercicioUid} e {@code sessaoUid} identificam a
     * sessão e o exercício do plano (com {@code alunoId} e {@code data}, acham a linha de {@code GET /alunos/{id}/sessoes-concluidas}); {@code vistoEm} nulo = o treinador ainda não abriu o treino com a nota (PUT .../notas/visto);
     * {@code trecho} até {@value AvisosDeNotaNoTreinoService#TRECHO} caracteres, sem quebra de linha e com "…" se cortou, nulo sem
     * {@code ALUNO_SENSIVEL_LER}; {@code texto} é a nota inteira (até 300 caracteres, como o aluno escreveu, só com espaços das pontas
     * tirados), nula sem a mesma permissão; {@code vistoPorNome} é quem deu o "visto" (nulo se ainda não, ou se saiu da equipe).
     * Dado sensível do aluno: fora do {@code toString}.
     */
    public record Aviso(UUID id, UUID alunoId, String alunoNome, String exercicioNome, UUID exercicioUid, UUID sessaoUid,
                        LocalDate data, Instant criadoEm, Instant vistoEm, String vistoPorNome, String trecho, String texto) {
        @Override
        public String toString() {
            return "Aviso[id=" + id + "]";
        }
    }
}
