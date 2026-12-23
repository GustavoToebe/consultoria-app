package br.com.treinos.api.atencao;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** JPQL derivada: o {@code @TenantId} recorta pela consultoria da sessão. */
public interface RegraDeAtencaoRepository extends JpaRepository<RegraDeAtencao, UUID> {

    List<RegraDeAtencao> findAllByOrderByCriadoEmAscIdAsc();

    List<RegraDeAtencao> findByAtivaTrue();

    /** A regra ligada do modelo sem pergunta (no máximo uma por consultoria, pelo índice único). */
    Optional<RegraDeAtencao> findByTipoAndAtivaTrue(TipoDeRegra tipo);

    /** A do modelo sem pergunta, ligada ou não. */
    Optional<RegraDeAtencao> findFirstByTipo(TipoDeRegra tipo);
}
