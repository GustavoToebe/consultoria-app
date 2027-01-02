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

    /** O que ninguém confirmou e o que pode ter pedido de correção, da consultoria inteira. */
    @Query("select c from CuidadoSaude c where c.dados.situacao = br.com.treinos.api.cuidados.CuidadoSaude$Situacao.INFORMADO or "
            + "exists (select 1 from CuidadoEvento e where e.cuidadoId = c.id and e.tipo = br.com.treinos.api.cuidados.CuidadoEvento$Tipo.CORRECAO_PEDIDA)")
    List<CuidadoSaude> paraRevisar();

    Optional<CuidadoSaude> findByIdAndAlunoId(UUID id, UUID alunoId);

    Optional<CuidadoSaude> findByAlunoIdAndPedidoId(UUID alunoId, UUID pedidoId);

    /** Quais destes alunos têm um cuidado de algum destes tipos nesta situação. */
    @Query("select distinct c.alunoId from CuidadoSaude c where c.alunoId in :alunoIds and c.dados.situacao = :situacao "
            + "and c.dados.tipo in :tipos")
    Set<UUID> alunosCom(Collection<UUID> alunoIds, Situacao situacao, Collection<Tipo> tipos);
}
