package br.com.treinos.api.satisfacao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** JPQL com {@code @TenantId}: sempre recortada pela consultoria da sessão; {@code responsavelId} é a trava (nulo = todos). */
public interface SatisfacaoRespostaAreaRepository extends JpaRepository<SatisfacaoRespostaArea, UUID> {

    List<SatisfacaoRespostaArea> findByRespostaIdInOrderByOrdemAsc(Collection<UUID> respostaIds);

    @Query("select a from SatisfacaoRespostaArea a where a.respostaId in "
            + "(select r.id from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate"
            + " and (:responsavelId is null or exists (select 1 from Aluno al where al.id = r.alunoId and al.responsavelId = :responsavelId)))")
    List<SatisfacaoRespostaArea> doPeriodo(Instant de, Instant ate, UUID responsavelId);
}
