package br.com.treinos.api.agente.fontes;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface AgenteFonteTrechoRepository extends JpaRepository<AgenteFonteTrecho, UUID> {

    List<AgenteFonteTrecho> findByFonteIdOrderByOrdemAsc(UUID fonteId);

    /** {@code [fonteId, quantos]} das fontes com trecho bloqueado. */
    @Query("select t.fonteId, count(t) from AgenteFonteTrecho t where t.bloqueado = true group by t.fonteId")
    List<Object[]> bloqueadosPorFonte();
}
