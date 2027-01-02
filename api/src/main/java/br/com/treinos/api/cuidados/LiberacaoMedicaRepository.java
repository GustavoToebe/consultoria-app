package br.com.treinos.api.cuidados;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface LiberacaoMedicaRepository extends JpaRepository<LiberacaoMedica, UUID> {

    @Query("select l from LiberacaoMedica l where l.alunoId = :alunoId order by l.data desc nulls last, l.criadoEm desc")
    List<LiberacaoMedica> doAluno(UUID alunoId);

    long countByAlunoId(UUID alunoId);

    Optional<LiberacaoMedica> findByIdAndAlunoId(UUID id, UUID alunoId);

    Optional<LiberacaoMedica> findByAlunoIdAndPedidoId(UUID alunoId, UUID pedidoId);
}
