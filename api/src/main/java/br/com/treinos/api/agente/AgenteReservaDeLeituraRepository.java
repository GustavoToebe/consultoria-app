package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface AgenteReservaDeLeituraRepository extends JpaRepository<AgenteReservaDeLeitura, UUID> {

    boolean existsByCriadoEmBefore(Instant limite);

    List<AgenteReservaDeLeitura> findByCriadoEmBefore(Instant limite);
}
