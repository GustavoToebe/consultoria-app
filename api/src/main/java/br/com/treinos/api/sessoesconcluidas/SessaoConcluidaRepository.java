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

    List<SessaoConcluida> findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(UUID alunoId, String situacao,
                                                                                     LocalDate de, LocalDate ate);

    /** O primeiro dia com conclusão aceita do aluno (relatório "desde o início"); nulo = nenhuma. */
    @Query("select min(s.data) from SessaoConcluida s where s.alunoId = :alunoId and s.situacao = 'ACEITO' and s.concluida = true")
    LocalDate primeiroDia(UUID alunoId);

    /** As conclusões aceitas (não reabertas) destes alunos nestes dias, só-guia inclusive (o "Treinando agora" as tira). */
    List<SessaoConcluida> findByAlunoIdInAndSituacaoAndConcluidaTrueAndDataIn(Collection<UUID> alunoIds, String situacao,
                                                                              Collection<LocalDate> datas);

    /**
     * Quantos treinos do aluno estão concluídos, em todo o histórico (a consultoria sai do {@code @TenantId}). Não conta a conclusão
     * de sessão só de guia sem série marcada ({@code so_guia}, V183): ela não é treino com carga. Vale também para a frequência, o
     * ranking e o perfil da comunidade.
     */
    @Query("select count(s) from SessaoConcluida s where s.alunoId = :alunoId and s.situacao = :situacao and s.concluida = true "
            + "and s.soGuia = false")
    long countByAlunoIdAndSituacaoAndConcluidaTrue(UUID alunoId, String situacao);

    /** Os dias (sem repetir, do mais antigo ao mais novo) em que o aluno concluiu algum treino em [{@code de}, {@code ate}]: só datas. */
    @Query("select distinct s.data from SessaoConcluida s where s.alunoId = :alunoId and s.situacao = 'ACEITO' "
            + "and s.concluida = true and s.soGuia = false and s.data between :de and :ate order by s.data asc")
    List<LocalDate> diasConcluidos(UUID alunoId, LocalDate de, LocalDate ate);

    /** Uma sessão concluída do aluno para o XP: o dia, o resultado e (para a semana completa) a versão e a sessão do plano. */
    record SessaoParaXp(LocalDate data, String resultado, UUID planoVersaoId, UUID sessaoUid) {
    }

    /** Todas as sessões concluídas (aceitas, não reabertas) do aluno: a base do XP, que não tem janela (janela faria o XP cair). */
    @Query("select new br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository$SessaoParaXp(s.data, s.resultado, "
            + "s.planoVersaoId, s.sessaoUid) from SessaoConcluida s where s.alunoId = :alunoId and s.situacao = 'ACEITO' "
            + "and s.concluida = true and s.soGuia = false")
    List<SessaoParaXp> sessoesParaXp(UUID alunoId);

    /**
     * Sessões concluídas (aceitas, não reabertas, completas ou parciais, sem a só-guia sem série: {@code so_guia}, V183) dos alunos em [{@code de}, {@code ate}]: uma linha por
     * (aluno, versão, sessão, data). A mesma condição serve à contagem do "Início" e à lista que o cartão abre
     * ({@code TreinosConcluidosService}), para os dois números baterem. A consultoria sai do {@code @TenantId}.
     */
    String CONCLUIDAS_DOS_ALUNOS = "from SessaoConcluida s where s.alunoId in :alunoIds and s.situacao = 'ACEITO' "
            + "and s.concluida = true and s.soGuia = false and s.data between :de and :ate";

    @Query("select count(s) " + CONCLUIDAS_DOS_ALUNOS)
    long contarConcluidasDosAlunos(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    @Query("select s " + CONCLUIDAS_DOS_ALUNOS)
    List<SessaoConcluida> concluidasDosAlunos(Collection<UUID> alunoIds, LocalDate de, LocalDate ate);

    /** A sessão concluída com trava: marcar o "Visto" duas vezes ao mesmo tempo fica em série (e não duplica). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SessaoConcluida s where s.id = :id")
    Optional<SessaoConcluida> travar(UUID id);

    /** {@link #travar} de várias, na ordem do id (dois lotes ao mesmo tempo não se cruzam). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SessaoConcluida s where s.id in :ids order by s.id")
    List<SessaoConcluida> travarTodas(Collection<UUID> ids);

    /** Automações: o que foi concluído (aceito) destes alunos, do dia {@code desde} em diante e gravado depois de {@code depois}. */
    @org.springframework.data.jpa.repository.Query("select s from SessaoConcluida s where s.alunoId in :alunoIds and s.concluida = true "
            + "and s.situacao = 'ACEITO' and s.data >= :desde and s.atualizadoEm >= :depois order by s.atualizadoEm, s.id")
    java.util.List<SessaoConcluida> concluidasDesde(java.util.Collection<java.util.UUID> alunoIds, java.time.LocalDate desde,
                                                    java.time.Instant depois);
}
