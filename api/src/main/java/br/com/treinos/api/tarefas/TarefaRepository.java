package br.com.treinos.api.tarefas;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Tarefas. Leitura filtrada pelo {@code @TenantId}; toda busca de tela leva também o dono (a sessão), então a de outro membro ou
 * de outra consultoria nunca aparece (404 no serviço). Os {@code delete} em lote levam a consultoria explícita.
 */
public interface TarefaRepository extends JpaRepository<Tarefa, UUID> {

    List<Tarefa> findByDonoIdOrderByCriadaEmAscIdAsc(UUID donoId);

    Optional<Tarefa> findByIdAndDonoId(UUID id, UUID donoId);

    Optional<Tarefa> findByDonoIdAndPedidoId(UUID donoId, UUID pedidoId);

    Optional<Tarefa> findByDonoIdAndGeradaDeId(UUID donoId, UUID geradaDeId);

    /** O aluno da tarefa (direto ou pela inscrição que virou ele), sem carregar a linha: é o que se trava antes dela. */
    @Query("select coalesce(t.alunoId, (select i.alunoId from Inscricao i where i.id = t.inscricaoId)) from Tarefa t "
            + "where t.id = :id and t.donoId = :donoId")
    Optional<UUID> alunoDaTarefa(@Param("id") UUID id, @Param("donoId") UUID donoId);

    /** Trava a linha: dois toques na bolinha ficam em série. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Tarefa t where t.id = :id and t.donoId = :donoId")
    Optional<Tarefa> travar(@Param("id") UUID id, @Param("donoId") UUID donoId);

    /** As do dono ligadas ao aluno ou à inscrição que virou ele (exportação). */
    @Query("select t from Tarefa t where t.donoId = :donoId and (t.alunoId = :alunoId "
            + "or t.inscricaoId in (select i.id from Inscricao i where i.alunoId = :alunoId)) order by t.criadaEm, t.id")
    List<Tarefa> doDonoSobre(@Param("donoId") UUID donoId, @Param("alunoId") UUID alunoId);

    @Modifying
    @Query("delete from Tarefa t where t.consultoriaId = :consultoriaId and t.alunoId = :alunoId")
    void apagarDoAluno(@Param("consultoriaId") UUID consultoriaId, @Param("alunoId") UUID alunoId);

    @Modifying
    @Query("delete from Tarefa t where t.consultoriaId = :consultoriaId and t.concluidaEm < :limite")
    int apagarConcluidasAntes(@Param("consultoriaId") UUID consultoriaId, @Param("limite") Instant limite);
}
