package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

/** Filtradas pela consultoria da sessão ({@code @TenantId}). */
interface ModeloEnviadoRepository extends JpaRepository<ModeloEnviado, UUID> {
}
