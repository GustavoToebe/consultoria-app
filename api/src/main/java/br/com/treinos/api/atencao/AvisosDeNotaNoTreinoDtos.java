package br.com.treinos.api.atencao;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrato de {@code GET /notas-de-exercicio/avisos}: ids, nomes, datas e, só para quem tem {@code ALUNO_SENSIVEL_LER}, um trecho
 * curto da nota. Nunca o texto inteiro (D7, Gustavo, 07/12; mantido por ele em 21/12): a nota inteira se lê em
 * {@code GET /alunos/{id}/notas-de-exercicio}, que já exige a permissão do dado sensível.
 */
public final class AvisosDeNotaNoTreinoDtos {

    private AvisosDeNotaNoTreinoDtos() {
    }

    /**
     * {@code avisos}: até {@value AvisosDeNotaNoTreinoService#LIMITE}; primeiro os não vistos com dor (do mais novo ao mais antigo,
     * mesmo os mais antigos que o corte), depois os demais pelo mais novo; sem {@code ALUNO_SENSIVEL_LER}, só pelo mais novo.
     * {@code totalParaVer}: contagem exata dos não vistos na janela e no filtro de responsável, sem o corte.
     */
    public record Avisos(List<Aviso> avisos, int totalParaVer) { }

    /** Corpo de {@code POST /notas-de-exercicio/avisos/vistas}: os avisos da lista na tela (até {@value MarcarVistas#MAXIMO}). */
    public record MarcarVistas(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(min = 1, max = MarcarVistas.MAXIMO)
                               List<@jakarta.validation.constraints.NotNull UUID> ids) {
        public static final int MAXIMO = 100;
    }

    /**
     * Quantos avisos passaram a vistos agora (os que já estavam vistos não contam) e quais ficaram de fora por mencionar dor: o
     * lote nunca marca nota de dor, que só sai uma a uma ({@code PUT .../avisos/{id}/visto}).
     */
    public record Marcadas(int marcadas, List<UUID> mantidasPorDor) { }

    /**
     * {@code exercicioNome} nulo se o exercício já não está na versão do plano; {@code exercicioUid} e {@code sessaoUid} identificam a
     * sessão e o exercício do plano (com {@code alunoId} e {@code data}, acham a linha de {@code GET /alunos/{id}/sessoes-concluidas}); {@code vistoEm} nulo = o treinador ainda não abriu o treino com a nota (PUT .../notas/visto);
     * {@code trecho} até {@value AvisosDeNotaNoTreinoService#TRECHO} caracteres, sem quebra de linha e com "…" se cortou, nulo sem
     * {@code ALUNO_SENSIVEL_LER}; {@code vistoPorNome} é quem deu o "visto" (nulo se ainda não, ou se saiu da equipe);
     * {@code dor}: a nota inteira menciona dor ou lesão ({@link DorNaNota}, também depois do trecho), nulo sem {@code ALUNO_SENSIVEL_LER}.
     * Dado sensível do aluno: fora do {@code toString}.
     */
    public record Aviso(UUID id, UUID alunoId, String alunoNome, String exercicioNome, UUID exercicioUid, UUID sessaoUid,
                        LocalDate data, Instant criadoEm, Instant vistoEm, String vistoPorNome, String trecho, Boolean dor) {
        @Override
        public String toString() {
            return "Aviso[id=" + id + "]";
        }
    }
}
