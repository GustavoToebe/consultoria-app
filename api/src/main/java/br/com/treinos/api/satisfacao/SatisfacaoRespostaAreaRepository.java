package br.com.treinos.api.satisfacao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** JPQL com {@code @TenantId}: sempre recortada pela consultoria da sessão. */
public interface SatisfacaoRespostaAreaRepository extends JpaRepository<SatisfacaoRespostaArea, UUID> {

    List<SatisfacaoRespostaArea> findByRespostaIdInOrderByOrdemAsc(Collection<UUID> respostaIds);

    @Query("select a from SatisfacaoRespostaArea a where a.respostaId in "
            + "(select r.id from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate)")
    List<SatisfacaoRespostaArea> doPeriodo(Instant de, Instant ate);
}
