package br.com.treinos.api.placas;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
public interface PlacasDoExercicioRepository extends JpaRepository<PlacasDoExercicio, PlacasDoExercicio.Chave> {

    List<PlacasDoExercicio> findByAlunoIdOrderByExercicioId(UUID alunoId);

    // Sem clearAutomatically: roda no meio da anonimização e não pode desligar o aluno já travado do contexto.
    @Modifying(flushAutomatically = true)
    @Query("delete from PlacasDoExercicio p where p.consultoriaId = :consultoriaId and p.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
