package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

/** Filtradas pela consultoria da sessão ({@code @TenantId}). */
interface RespostaProntaRepository extends JpaRepository<RespostaPronta, UUID> {

    List<RespostaPronta> findAllByOrderByTituloAscIdAsc();
}
