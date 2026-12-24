package br.com.treinos.api.aparelhos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
public interface AparelhoDoAlunoRepository extends JpaRepository<AparelhoDoAluno, AparelhoDoAluno.Chave> {

    List<AparelhoDoAluno> findByAlunoIdOrderById(UUID alunoId);

    // Sem clearAutomatically: roda no meio da anonimização e não pode desligar o aluno já travado do contexto.
    @Modifying(flushAutomatically = true)
    @Query("delete from AparelhoDoAluno a where a.consultoriaId = :consultoriaId and a.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
