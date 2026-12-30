package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Situacao;
import br.com.treinos.api.cuidados.CuidadoSaude.Tipo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface CuidadoSaudeRepository extends JpaRepository<CuidadoSaude, UUID> {

    @Query("select c from CuidadoSaude c where c.alunoId = :alunoId order by c.dados.inicio desc nulls last, c.informadoEm desc")
    List<CuidadoSaude> doAluno(UUID alunoId);

    Optional<CuidadoSaude> findByIdAndAlunoId(UUID id, UUID alunoId);

    Optional<CuidadoSaude> findByAlunoIdAndPedidoId(UUID alunoId, UUID pedidoId);

    /** Quais destes alunos têm um cuidado de algum destes tipos nesta situação. */
    @Query("select distinct c.alunoId from CuidadoSaude c where c.alunoId in :alunoIds and c.dados.situacao = :situacao "
            + "and c.dados.tipo in :tipos")
    Set<UUID> alunosCom(Collection<UUID> alunoIds, Situacao situacao, Collection<Tipo> tipos);
}
