package br.com.treinos.api.automacoes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface RespostaDeAutomacaoRepository extends JpaRepository<RespostaDeAutomacao, UUID> {

    List<RespostaDeAutomacao> findByEntregaIdInOrderByCriadaEmAscIdAsc(Collection<UUID> entregaIds);

    long countByEntregaIdAndDoAlunoTrue(UUID entregaId);
}
