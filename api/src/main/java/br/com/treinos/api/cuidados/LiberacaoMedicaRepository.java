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

    /** A liberação de maior validade de cada aluno, quando já venceu. */
    @org.springframework.data.jpa.repository.Query("select l from LiberacaoMedica l where l.validade < :hoje and not exists "
            + "(select 1 from LiberacaoMedica o where o.alunoId = l.alunoId and o.id <> l.id and "
            + "(o.validade is null or o.validade > l.validade or (o.validade = l.validade and o.id > l.id)))")
    java.util.List<LiberacaoMedica> vencidas(java.time.LocalDate hoje);
}
