package br.com.treinos.api.agente.fontes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface AgenteFonteArquivoRepository extends JpaRepository<AgenteFonteArquivo, UUID> {
}
