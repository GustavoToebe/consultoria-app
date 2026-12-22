package br.com.treinos.api.exames;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
interface ExameArquivoRepository extends JpaRepository<ExameArquivo, UUID> {

    List<ExameArquivo> findByAlunoIdOrderByCriadoEmAscIdAsc(UUID alunoId);

    List<ExameArquivo> findByExameIdOrderByCriadoEmAscIdAsc(UUID exameId);

    Optional<ExameArquivo> findByIdAndExameId(UUID id, UUID exameId);

    long countByExameId(UUID exameId);

    @Query("select a.id from ExameArquivo a where a.consultoriaId = :consultoriaId and a.alunoId = :alunoId")
    List<UUID> idsDoAluno(UUID consultoriaId, UUID alunoId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameArquivo a where a.exameId = :exameId")
    int apagarDoExame(UUID exameId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameArquivo a where a.consultoriaId = :consultoriaId and a.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
