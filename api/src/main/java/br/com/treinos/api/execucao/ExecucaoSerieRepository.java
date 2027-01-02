package br.com.treinos.api.execucao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Leituras das séries registradas. Já filtradas pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface ExecucaoSerieRepository extends JpaRepository<ExecucaoSerie, UUID> {

    record UltimoRegistro(UUID alunoId, LocalDate data) {
    }

    /** O dia mais recente com série de trabalho e carga de um exercício (id nulo = livre) numa versão do plano. */
    record RegistroDeTrabalho(UUID planoVersaoId, UUID exercicioUid, UUID exercicioId, LocalDate data) {
    }

    /** Uma série concluída num dia; se ela faz o dia contar (não é só de guia) só a versão diz. */
    record DiaComTreino(UUID alunoId, LocalDate data, UUID planoVersaoId, UUID serieUid) {
    }

    /** Maior repetição feita com uma carga, numa série do plano de uma versão (recordes da semana: base de antes do período). */
    record MelhorRepeticao(UUID alunoId, UUID exercicioId, UUID planoVersaoId, UUID serieUid, String perfilId, BigDecimal carga,
                            Integer repeticoes, UUID ligacaoId) {
    }

    /**
     * As séries concluídas de vários alunos num período, numa leitura só (a lista de atualizações conta por janela em memória).
     * shortcut: uma linha por série; se a lista pesar, guardar o papel na própria série e voltar ao distinct por dia.
     */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$DiaComTreino(e.alunoId, e.data, e.planoVersaoId, e.serieUid) "
            + "from ExecucaoSerie e where e.alunoId in :alunoIds and e.concluida = true and e.data between :de and :ate")
    List<DiaComTreino> diasComTreino(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    List<ExecucaoSerie> findByAlunoIdAndDataBetweenOrderByDataDesc(UUID alunoId, LocalDate de, LocalDate ate);

    /**
     * Linha que conta como registro do aluno: fica de fora a que só tem a montagem (série com etapas com o peso montado e nada
     * feito), que não é dia treinado.
     */
    String COM_REGISTRO = "(e.concluida = true or e.carga is not null or e.repeticoes is not null or e.montagem is null)";

    /** O primeiro dia com registro do aluno (relatório "desde o início"); nulo = nunca registrou. */
    @Query("select min(e.data) from ExecucaoSerie e where e.alunoId = :alunoId")
    LocalDate primeiroDia(UUID alunoId);

    /**
     * Séries concluídas do período, de um ou vários alunos (em lotes), para achar as feitas em exercício trocado (quem chama
     * compara com o plano da versão).
     */
    List<ExecucaoSerie> findByAlunoIdInAndConcluidaTrueAndExercicioIdIsNotNullAndDataBetweenOrderByDataDescIdAsc(
            Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(e.alunoId, max(e.data)) "
            + "from ExecucaoSerie e where e.alunoId in :alunoIds and " + COM_REGISTRO + " group by e.alunoId")
    List<UltimoRegistro> ultimoRegistro(Collection<UUID> alunoIds);

    /** O último registro antes de {@code antes} ("Voltaram a registrar": o dia em que o sumiço começou). */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(e.alunoId, max(e.data)) "
            + "from ExecucaoSerie e where e.alunoId in :alunoIds and e.data < :antes and " + COM_REGISTRO + " group by e.alunoId")
    List<UltimoRegistro> ultimoRegistroAntes(Collection<UUID> alunoIds, LocalDate antes);

    /** Os dias com registro de cada aluno a partir de {@code desde} (sem repetir o dia). */
    @Query("select distinct new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(e.alunoId, e.data) "
            + "from ExecucaoSerie e where e.alunoId in :alunoIds and e.data >= :desde and " + COM_REGISTRO)
    List<UltimoRegistro> diasComRegistro(Collection<UUID> alunoIds, LocalDate desde);

    /** A sessão (versão e uid) registrada no último dia com registro de cada aluno; dia com duas sessões traz as duas. */
    record SessaoDoUltimoDia(UUID alunoId, LocalDate data, UUID planoVersaoId, UUID sessaoUid) {
    }

    @Query("select distinct new br.com.treinos.api.execucao.ExecucaoSerieRepository$SessaoDoUltimoDia(e.alunoId, e.data, e.planoVersaoId, e.sessaoUid) "
            + "from ExecucaoSerie e where e.alunoId in :alunoIds "
            + "and " + COM_REGISTRO + " and e.data = (select max(e2.data) from ExecucaoSerie e2 where e2.alunoId = e.alunoId "
            + "and (e2.concluida = true or e2.carga is not null or e2.repeticoes is not null or e2.montagem is null))")
    List<SessaoDoUltimoDia> sessoesDoUltimoDia(Collection<UUID> alunoIds);

    /** Progresso: séries que contam como trabalho (papel na metodologia da versão), com carga comum registrada. */
    List<ExecucaoSerie> findByAlunoIdAndExercicioIdAndContaNoProgressoTrueAndCargaNotNullOrderByDataAsc(
            UUID alunoId, UUID exercicioId);

    /** Última carga: um item por exercício e versão do aluno, antes de {@code antes}; quem chama casa por id, uid ou nome. */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$RegistroDeTrabalho(e.planoVersaoId, e.exercicioUid, "
            + "e.exercicioId, max(e.data)) from ExecucaoSerie e where e.alunoId = :alunoId and e.serieTrabalho = true "
            + "and e.carga is not null and e.data < :antes group by e.planoVersaoId, e.exercicioUid, e.exercicioId")
    List<RegistroDeTrabalho> registrosDeTrabalho(UUID alunoId, LocalDate antes);

    /** As séries de trabalho com carga desses exercícios nessas datas (quem chama casa exercício e data). */
    List<ExecucaoSerie> findByAlunoIdAndExercicioUidInAndSerieTrabalhoTrueAndCargaNotNullAndDataIn(
            UUID alunoId, Collection<UUID> exercicioUids, Collection<LocalDate> datas);

    /**
     * Recordes pessoais (Engajamento 0.2): séries feitas com carga e repetições e sem etapas, antes de {@code ate}, dos
     * exercícios do plano. Quem chama ainda confere, pela versão, que a série é simples (sem técnica).
     */
    List<ExecucaoSerie> findByAlunoIdAndExercicioIdInAndConcluidaTrueAndCargaNotNullAndRepeticoesNotNullAndEtapasIsNullAndDataBefore(
            UUID alunoId, Collection<UUID> exercicioIds, LocalDate ate);

    /** Exercícios em que o aluno já fez série com carga e repetições e sem etapas (perfil do colega: recordes de carga). */
    @Query("select distinct e.exercicioId from ExecucaoSerie e where e.alunoId = :alunoId and e.concluida = true "
            + "and e.carga is not null and e.repeticoes is not null and e.etapas is null and e.exercicioId is not null")
    List<UUID> exerciciosComSerieFeita(UUID alunoId);

    /** Uma série feita: o "N de M séries" da lista de treinos concluídos e a conclusão do treino. */
    record SerieFeita(UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data, UUID serieUid) {
    }

    /**
     * As séries feitas do período, de vários alunos. Sem agrupar no banco: se a série é de aquecimento só a versão diz.
     * shortcut: uma linha por série; se um período longo pesar, guardar o papel na própria série e voltar a agrupar.
     */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$SerieFeita(e.alunoId, e.planoVersaoId, e.sessaoUid, "
            + "e.data, e.serieUid) from ExecucaoSerie e where e.alunoId in :alunoIds and e.concluida = true "
            + "and e.data between :de and :ate")
    List<SerieFeita> seriesFeitasPorSessao(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    /** A última montagem de cada exercício por aparelho ({@code AparelhoService}), pela ordem da execução. */
    List<ExecucaoSerie> findTop2000ByAlunoIdAndMontagemNotNullAndExercicioIdNotNullOrderByDataDescAlteradoNoAparelhoEmDesc(UUID alunoId);

    /** Recordes da semana (Engajamento 0.5): as séries simples candidatas do período, de vários alunos. */
    List<ExecucaoSerie> findByAlunoIdInAndConcluidaTrueAndCargaNotNullAndRepeticoesNotNullAndEtapasIsNullAndDataBetween(
            Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    /**
     * Recordes da semana: as de antes do período, dos mesmos alunos e exercícios, já agrupadas por aluno, exercício, versão,
     * série, posição da alavanca e carga com a maior repetição (basta para a maior carga, o maior volume e as repetições por carga).
     */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$MelhorRepeticao(e.alunoId, e.exercicioId, "
            + "e.planoVersaoId, e.serieUid, e.perfilId, e.carga, max(e.repeticoes), e.ligacaoId) from ExecucaoSerie e "
            + "where e.alunoId in :alunoIds and e.exercicioId in :exercicioIds and e.concluida = true and e.carga is not null "
            + "and e.repeticoes is not null and e.etapas is null and e.data < :ate "
            + "group by e.alunoId, e.exercicioId, e.planoVersaoId, e.serieUid, e.perfilId, e.carga, e.ligacaoId")
    List<MelhorRepeticao> melhoresAntesDe(Collection<UUID> alunoIds, Collection<UUID> exercicioIds, LocalDate ate);

    /** A última data em que uma série do plano foi feita; se ela conta como treino só a versão diz. */
    record UltimaVezDaSerie(UUID exercicioId, UUID planoVersaoId, UUID serieUid, LocalDate data) {
    }

    /** Coluna "Anterior" (Engajamento 0.3): a última data, antes de {@code ate}, de cada série feita desses exercícios. */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimaVezDaSerie(e.exercicioId, e.planoVersaoId, "
            + "e.serieUid, max(e.data)) from ExecucaoSerie e where e.alunoId = :alunoId and e.exercicioId in :exercicioIds "
            + "and e.concluida = true and e.data < :ate group by e.exercicioId, e.planoVersaoId, e.serieUid")
    List<UltimaVezDaSerie> ultimaVezDasSeries(UUID alunoId, Collection<UUID> exercicioIds, LocalDate ate);

    /** As séries feitas desses exercícios nessas datas (quem chama casa exercício e data). */
    List<ExecucaoSerie> findByAlunoIdAndExercicioIdInAndConcluidaTrueAndDataIn(
            UUID alunoId, Collection<UUID> exercicioIds, Collection<LocalDate> datas);

    /** Séries de um (aluno, dia, sessão, versão) entre as mais recentes: um item da atividade recente do Início. */
    record SessaoRecente(UUID alunoId, LocalDate data, UUID sessaoUid, UUID planoVersaoId, long series) {
    }

    /**
     * Atividade recente do Início, passo 1: o {@code recebidoEm} da série na posição pedida (a 300ª, por {@code Pageable}) entre as
     * mais recentes dos alunos do escopo (o teto vale dentro do escopo, não da consultoria). Vazio = há menos séries que isso.
     */
    @Query("select e.recebidoEm from ExecucaoSerie e where e.consultoriaId = :consultoriaId and e.alunoId in :alunoIds "
            + "and " + COM_REGISTRO + " order by e.recebidoEm desc")
    List<java.time.Instant> recebidoNaPosicao(UUID consultoriaId, Collection<UUID> alunoIds,
                                              org.springframework.data.domain.Pageable posicao);

    /**
     * Atividade recente do Início, passo 2: as séries recebidas desde {@code desde} agrupadas por aluno, dia, sessão e versão, do
     * grupo com a série mais recente para o mais antigo; o teto ({@code Pageable}) vem do banco, sem carregar as séries.
     */
    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$SessaoRecente(e.alunoId, e.data, e.sessaoUid, "
            + "e.planoVersaoId, count(e)) from ExecucaoSerie e where e.consultoriaId = :consultoriaId and e.alunoId in :alunoIds "
            + "and e.recebidoEm >= :desde and " + COM_REGISTRO + " group by e.alunoId, e.data, e.sessaoUid, e.planoVersaoId order by max(e.recebidoEm) desc")
    List<SessaoRecente> sessoesRecentes(UUID consultoriaId, Collection<UUID> alunoIds, java.time.Instant desde,
                                        org.springframework.data.domain.Pageable teto);
}
