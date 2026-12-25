package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.UltimaCarga;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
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
     *
     * <p>Só na lista do treinador na ficha (nas outras leituras não saem): {@code vistoPorNome} (nulo se não foi visto ou se quem
     * viu saiu da equipe), {@code comentarioComDor} e {@code notaComDor} (nulos sem {@code ALUNO_SENSIVEL_LER}),
     * {@code seriesFeitas} e {@code seriesPrevistas} (como na lista do Início) e {@code capa}, a mídia da miniatura (nula sem
     * mídia ou restrito).</p>
     */
    public record SessaoConcluidaLinha(UUID id, UUID planoVersaoId, UUID sessaoUid, String sessaoNome, LocalDate data,
                                       boolean concluida, String resultado, Integer duracaoSegundos, String nome,
                                       Instant inicioEm, Integer esforco, String comentario, boolean comNota, int midias,
                                       Instant vistoEm, boolean restrito, boolean soGuia,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) String vistoPorNome,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) Boolean comentarioComDor,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) Boolean notaComDor,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) Long seriesFeitas,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) Integer seriesPrevistas,
                                       @JsonInclude(JsonInclude.Include.NON_NULL) Capa capa) {

        SessaoConcluidaLinha comAcompanhamento(String vistoPor, Boolean dorNoComentario, Boolean dorNaNota, long feitas,
                                               Integer previstas, Capa miniatura) {
            return new SessaoConcluidaLinha(id, planoVersaoId, sessaoUid, sessaoNome, data, concluida, resultado, duracaoSegundos,
                    nome, inicioEm, esforco, comentario, comNota, midias, vistoEm, restrito, soGuia, vistoPor, dorNoComentario,
                    dorNaNota, feitas, previstas, miniatura);
        }

        @Override
        public String toString() {
            return "SessaoConcluidaLinha[planoVersaoId=" + planoVersaoId + ", sessaoUid=" + sessaoUid + ", data=" + data + "]";
        }
    }

    /** A primeira foto {@code OK} da sessão ou, sem foto, o vídeo. */
    public record Capa(UUID id, String tipo) {
    }

    /** "Marcar todos como vistos": os ids das sessões concluídas do aluno. */
    public record MarcarVistosRequest(@NotEmpty @Size(max = 100) List<@NotNull UUID> ids) {
    }

    /** O que o lote marcou agora (os já vistos ficam de fora) e o que ficou para ver por falar de dor. */
    public record VistosEmLote(Instant vistoEm, List<UUID> marcadas, List<UUID> mantidasPorDor) {
    }

    /**
     * O que o "Ver treino" junta às séries feitas: os exercícios do plano na ordem dele (nulo sem a versão), a última carga de
     * trabalho de antes deste dia e os {@code exercicioUid} com recorde no treino.
     */
    public record ComparacaoDoTreino(List<IndiceVersao.ExercicioDaSessao> plano, Map<UUID, UltimaCarga> anteriores,
                                     Set<UUID> recordes) {
    }

    /** Resposta do "Visto": quando ficou marcado. */
    public record Visto(Instant vistoEm) {
    }

    /**
     * Lista do período e o total de sessões concluídas em todo o histórico do aluno (não só no período). A mesma forma serve
     * ao aluno e ao treinador; para o treinador sem {@code ALUNO_SENSIVEL_LER} cada linha vem {@code restrito}.
     * {@code ultimoSinalAoVivoEm} (só na ficha): quando chegou o último sinal de treino em andamento ("Treinando agora").
     */
    public record SessoesConcluidasResponse(long totalConcluidos, List<SessaoConcluidaLinha> sessoes,
                                            @JsonInclude(JsonInclude.Include.NON_NULL) Instant ultimoSinalAoVivoEm) {
    }
}
