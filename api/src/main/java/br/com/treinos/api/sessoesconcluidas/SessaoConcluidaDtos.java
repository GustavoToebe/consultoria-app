package br.com.treinos.api.sessoesconcluidas;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * "Concluir treino". A resposta do lote reaproveita {@code ExecucaoDtos.LoteResponse} (mesma fila do app). O
 * {@code comentario} é texto livre do aluno (dado sensível): os records que o carregam sobrescrevem {@code toString}
 * para ele (e a duração) nunca irem parar numa mensagem de log ou de erro.
 */
public final class SessaoConcluidaDtos {

    private SessaoConcluidaDtos() {
    }

    /**
     * Uma sessão concluída (ou reaberta) no aparelho. Sem Bean Validation por campo de propósito: registro ruim vira
     * {@code RECUSADO} com motivo, sem derrubar o lote inteiro. {@code resultado} é texto ({@code COMPLETA} ou
     * {@code PARCIAL}) pela mesma razão: valor desconhecido recusa só este registro.
     */
    public record RegistroSessaoConcluida(UUID id, UUID planoVersaoId, UUID sessaoUid, LocalDate data, Boolean concluida,
                                          String resultado, Long duracaoSegundos, String nome, Instant inicioEm,
                                          Long esforco, String comentario, Instant alteradoNoAparelhoEm) {
        @Override
        public String toString() {
            return "RegistroSessaoConcluida[id=" + id + "]";
        }
    }

    public record LoteSessoesConcluidasRequest(@NotNull @Size(max = 300) List<@NotNull RegistroSessaoConcluida> registros) {
        @Override
        public String toString() {
            return "LoteSessoesConcluidasRequest[registros=" + (registros == null ? 0 : registros.size()) + "]";
        }
    }

    /**
     * O que o aluno, o treinador e a exportação leem: só o que foi aceito, sem situação. {@code id} = o do aparelho (é o
     * que o "Visto" usa); {@code sessaoNome} = o nome da sessão na versão executada; {@code vistoEm} = quando o treinador
     * marcou "Visto" (Engajamento 0.5), nulo se não marcou. {@code nome} = o que o aluno deu ao treino (nulo = vale o
     * {@code sessaoNome}); {@code inicioEm} e {@code esforco} (0 a 10) são opcionais; {@code comNota} = há nota com texto de
     * algum exercício desta sessão e dia (vale mesmo sem {@code ALUNO_SENSIVEL_LER}: o texto é que fica nulo); {@code midias} =
     * quantas fotos e vídeos já estão {@code OK}. {@code restrito} = quem lê é da equipe sem {@code ALUNO_SENSIVEL_LER}: o
     * comentário, o esforço e as mídias (contagem zero) não vêm, e a nota fica só no {@code comNota}; nome, data, duração e o
     * resultado continuam. Sempre falso para o aluno. {@code soGuia} = conclusão só de guia sem série: aparece concluída, mas
     * não conta como treino com carga (o app a tira da frequência).
     */
    public record SessaoConcluidaLinha(UUID id, UUID planoVersaoId, UUID sessaoUid, String sessaoNome, LocalDate data,
                                       boolean concluida, String resultado, Integer duracaoSegundos, String nome,
                                       Instant inicioEm, Integer esforco, String comentario, boolean comNota, int midias,
                                       Instant vistoEm, boolean restrito, boolean soGuia) {
        @Override
        public String toString() {
            return "SessaoConcluidaLinha[planoVersaoId=" + planoVersaoId + ", sessaoUid=" + sessaoUid + ", data=" + data + "]";
        }
    }

    /** Resposta do "Visto": quando ficou marcado. */
    public record Visto(Instant vistoEm) {
    }

    /**
     * Lista do período e o total de sessões concluídas em todo o histórico do aluno (não só no período). A mesma forma serve
     * ao aluno e ao treinador; para o treinador sem {@code ALUNO_SENSIVEL_LER} cada linha vem {@code restrito}.
     */
    public record SessoesConcluidasResponse(long totalConcluidos, List<SessaoConcluidaLinha> sessoes) {
    }
}
