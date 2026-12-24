package br.com.treinos.api.agenda;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

/** Disponibilidade da reserva online; leitura filtrada pelo {@code @TenantId}. */
public interface ReservaDisponibilidadeRepository extends JpaRepository<ReservaDisponibilidade, UUID> {

    Optional<ReservaDisponibilidade> findByMembroId(UUID membroId);
}
