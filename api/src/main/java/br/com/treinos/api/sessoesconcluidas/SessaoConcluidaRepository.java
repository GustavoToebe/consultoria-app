package br.com.treinos.api.sessoesconcluidas;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Leituras das sessões concluídas. Já filtradas pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface SessaoConcluidaRepository extends JpaRepository<SessaoConcluida, UUID> {

    /**
     * A única definição de "treino concluído" (apelido {@code s}): aceita, não reaberta, completa ou parcial, sem a conclusão de
     * sessão só de guia sem série marcada ({@code so_guia}, V183), que não é treino com carga. Vale para frequência, XP, painel,
     * ranking, perfil da comunidade, atividade recente, automação e (no instante do corte, V260) desafio. Cada um põe o seu filtro.
     */
    String TREINO_CONCLUIDO = "s.situacao = 'ACEITO' and s.concluida = true and s.soGuia = false";

    List<SessaoConcluida> findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(UUID alunoId, String situacao,
                                                                                     LocalDate de, LocalDate ate);

    /** O primeiro dia com conclusão aceita do aluno (relatório "desde o início"); nulo = nenhuma. */
    @Query("select min(s.data) from SessaoConcluida s where s.alunoId = :alunoId and s.situacao = 'ACEITO' and s.concluida = true")
    LocalDate primeiroDia(UUID alunoId);

    /** As conclusões aceitas (não reabertas) destes alunos nestes dias, só-guia inclusive (o "Treinando agora" as tira). */
    List<SessaoConcluida> findByAlunoIdInAndSituacaoAndConcluidaTrueAndDataIn(Collection<UUID> alunoIds, String situacao,
                                                                              Collection<LocalDate> datas);

    /**
     * Quantos treinos do aluno estão concluídos, em todo o histórico (a consultoria sai do {@code @TenantId}).
     */
    @Query("select count(s) from SessaoConcluida s where s.alunoId = :alunoId and " + TREINO_CONCLUIDO)
    long contarConcluidas(UUID alunoId);

    /** Os dias (sem repetir, do mais antigo ao mais novo) em que o aluno concluiu algum treino em [{@code de}, {@code ate}]: só datas. */
    @Query("select distinct s.data from SessaoConcluida s where s.alunoId = :alunoId and " + TREINO_CONCLUIDO
            + " and s.data between :de and :ate order by s.data asc")
    List<LocalDate> diasConcluidos(UUID alunoId, LocalDate de, LocalDate ate);

    /** Uma sessão concluída do aluno para o XP: o dia, o resultado e (para a semana completa) a versão e a sessão do plano. */
    record SessaoParaXp(LocalDate data, String resultado, UUID planoVersaoId, UUID sessaoUid) {
    }

    /** Todas as sessões concluídas (aceitas, não reabertas) do aluno: a base do XP, que não tem janela (janela faria o XP cair). */
    @Query("select new br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository$SessaoParaXp(s.data, s.resultado, "
            + "s.planoVersaoId, s.sessaoUid) from SessaoConcluida s where s.alunoId = :alunoId and " + TREINO_CONCLUIDO)
    List<SessaoParaXp> sessoesParaXp(UUID alunoId);

    /**
     * Sessões concluídas ({@link #TREINO_CONCLUIDO}) dos alunos em [{@code de}, {@code ate}]: uma linha por
     * (aluno, versão, sessão, data). A mesma condição serve à contagem do "Início" e à lista que o cartão abre
     * ({@code TreinosConcluidosService}), para os dois números baterem. A consultoria sai do {@code @TenantId}.
     */
    String CONCLUIDAS_DOS_ALUNOS = "from SessaoConcluida s where s.alunoId in :alunoIds and " + TREINO_CONCLUIDO
            + " and s.data between :de and :ate";

    @Query("select count(s) " + CONCLUIDAS_DOS_ALUNOS)
    long contarConcluidasDosAlunos(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    @Query("select s " + CONCLUIDAS_DOS_ALUNOS)
    List<SessaoConcluida> concluidasDosAlunos(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    /**
     * Desafios: sessões destes alunos em [{@code de}, {@code ate}] que contavam como treino concluído no instante {@code corte}. A linha
     * sem mudança desde o corte responde por si; a que mudou depois, pela última transição anterior a ele (o que veio depois, como
     * nota, reabertura ou nova conclusão, não vale).
     */
    @Query("select s from SessaoConcluida s where s.alunoId in :alunoIds and s.data between :de and :ate "
            + "and ((s.atualizadoEm < :corte and " + TREINO_CONCLUIDO + ") or (s.atualizadoEm >= :corte "
            + "and exists (select 1 from SessaoConcluidaTransicao t where t.sessaoConcluidaId = s.id and t.treinoConcluido = true "
            + "and t.id = (select max(u.id) from SessaoConcluidaTransicao u where u.sessaoConcluidaId = s.id and u.em < :corte))))")
    List<SessaoConcluida> contavamEm(Collection<UUID> alunoIds, LocalDate de, LocalDate ate, java.time.Instant corte);

    /**
     * Sessões que já existiam no {@code corte} e cuja única prova de conclusão é uma gravação entre ele e {@code fechadoEm} (o
     * fechamento do resultado), sem o instante exato: não dá para saber se estavam concluídas no corte. Ficam fora do placar e vão
     * para a equipe conferir.
     */
    @Query("select s from SessaoConcluida s where s.alunoId in :alunoIds and s.data between :de and :ate and s.criadoEm < :corte "
            + "and (exists (select 1 from SessaoConcluidaTransicao t where t.sessaoConcluidaId = s.id and t.treinoConcluido = true "
            + "and t.emExato = false and t.em >= :corte and t.em < :fechadoEm) "
            + "or (" + TREINO_CONCLUIDO + " and s.atualizadoEm >= :corte and s.atualizadoEm < :fechadoEm "
            + "and not exists (select 1 from SessaoConcluidaTransicao v where v.sessaoConcluidaId = s.id)))")
    List<SessaoConcluida> semComprovacaoEm(Collection<UUID> alunoIds, LocalDate de, LocalDate ate, java.time.Instant corte,
                                           java.time.Instant fechadoEm);

    /** A sessão concluída com trava: marcar o "Visto" duas vezes ao mesmo tempo fica em série (e não duplica). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SessaoConcluida s where s.id = :id")
    Optional<SessaoConcluida> travar(UUID id);

    /** {@link #travar} de várias, na ordem do id (dois lotes ao mesmo tempo não se cruzam). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SessaoConcluida s where s.id in :ids order by s.id")
    List<SessaoConcluida> travarTodas(Collection<UUID> ids);

    /** Automações: o que foi concluído (aceito) destes alunos, do dia {@code desde} em diante e gravado depois de {@code depois}. */
    @Query("select s from SessaoConcluida s where s.alunoId in :alunoIds and " + TREINO_CONCLUIDO
            + " and s.data >= :desde and s.atualizadoEm >= :depois order by s.atualizadoEm, s.id")
    java.util.List<SessaoConcluida> concluidasDesde(java.util.Collection<java.util.UUID> alunoIds, java.time.LocalDate desde,
                                                    java.time.Instant depois);
}
