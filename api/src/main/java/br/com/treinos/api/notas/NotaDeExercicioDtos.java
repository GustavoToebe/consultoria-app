package br.com.treinos.api.notas;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Nota do aluno num exercício (V199). A resposta do lote reaproveita {@code ExecucaoDtos.LoteResponse} (mesma fila do app). O
 * {@code texto} é dado sensível do aluno: os records que o carregam sobrescrevem {@code toString} para ele nunca ir parar numa
 * mensagem de log ou de erro.
 */
public final class NotaDeExercicioDtos {

    private NotaDeExercicioDtos() {
    }

    /**
     * Uma nota escrita (ou apagada) no aparelho. Sem Bean Validation por campo de propósito: registro ruim vira {@code RECUSADO}
     * com motivo, sem derrubar o lote inteiro. {@code texto} em branco ou nulo = nota apagada.
     */
    public record RegistroNota(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID exercicioId,
                               LocalDate data, String texto, Instant alteradoNoAparelhoEm) {
        @Override
        public String toString() {
            return "RegistroNota[id=" + id + "]";
        }
    }

    public record LoteNotasRequest(@NotNull @Size(max = 300) List<@NotNull RegistroNota> registros) {
        @Override
        public String toString() {
            return "LoteNotasRequest[registros=" + (registros == null ? 0 : registros.size()) + "]";
        }
    }

    /**
     * O que o aluno lê (e a exportação leva): as notas aceitas, as apagadas inclusive ({@code texto} nulo), para outro aparelho
     * saber que a nota saiu. Sem situação. {@code vistoEm} = quando o treinador (com {@code ALUNO_SENSIVEL_LER}) abriu o treino com
     * esta nota; nulo se não abriu ou se o texto mudou depois.
     */
    public record NotaDoAluno(UUID id, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, UUID exercicioId, LocalDate data,
                              String texto, Instant alteradoNoAparelhoEm, Instant vistoEm) {
        @Override
        public String toString() {
            return "NotaDoAluno[id=" + id + "]";
        }
    }

    public record NotasDoAlunoResponse(List<NotaDoAluno> notas) {
    }

    /** A última nota com texto de um exercício da biblioteca (para a "Última vez" funcionar sem internet). */
    public record UltimaNota(UUID exercicioId, LocalDate data, String texto) {
        @Override
        public String toString() {
            return "UltimaNota[exercicioId=" + exercicioId + ", data=" + data + "]";
        }
    }

    public record UltimasNotasResponse(List<UltimaNota> ultimas) {
    }

    /**
     * O que o treinador lê: só notas com texto no banco; {@code texto} sai nulo sem {@code ALUNO_SENSIVEL_LER}.
     * {@code exercicioNome} é o do plano que o aluno executou (o da alternativa, se ele trocou); nulo se não achar. {@code atencao} =
     * a nota gerou aviso da regra "Nota no treino" (vale mesmo sem {@code ALUNO_SENSIVEL_LER}). {@code dor} = o texto fala de dor
     * ({@code DorNaNota}); nulo sem {@code ALUNO_SENSIVEL_LER}.
     */
    public record NotaParaTreinador(UUID id, UUID sessaoUid, UUID exercicioUid, UUID exercicioId, String exercicioNome,
                                    LocalDate data, String texto, boolean atencao, Boolean dor) {
        @Override
        public String toString() {
            return "NotaParaTreinador[id=" + id + "]";
        }
    }

    /**
     * {@code regraNotaNoTreino} = a regra de atenção "Nota no treino" vale para este aluno (ligada na consultoria e sem exceção que a
     * desligue); nula com a chave {@code TREINOS_REGRAS_ATENCAO_HABILITADO} desligada. Vai com a mesma permissão da lista
     * ({@code REGISTRO_LER}): é só um booleano da configuração, sem pergunta, limite nem dado do aluno.
     */
    public record NotasDoTreinadorResponse(List<NotaParaTreinador> notas, Boolean regraNotaNoTreino) {
    }

    /** Para a exportação LGPD do aluno: só as datas do aviso "Nota no treino" (sem texto, sem nome, sem id da nota). */
    public record AvisoDaNotaExportado(Instant criadoEm, Instant vistoEm) {
    }
}
