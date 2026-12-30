package br.com.treinos.api.academia;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
public interface AcademiaDoAlunoRepository extends JpaRepository<AcademiaDoAluno, UUID> {

    Optional<AcademiaDoAluno> findByAlunoId(UUID alunoId);

    // Sem clearAutomatically: roda no meio da anonimização e não pode desligar o aluno já travado do contexto.
    @Modifying(flushAutomatically = true)
    @Query("delete from AcademiaDoAluno a where a.consultoriaId = :consultoriaId and a.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
