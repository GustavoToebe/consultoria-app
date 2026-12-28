package br.com.treinos.api.agenda;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Links de reserva; leitura filtrada pelo {@code @TenantId}. A equipe só alcança os próprios (o membro vem da sessão). */
public interface ReservaLinkRepository extends JpaRepository<ReservaLink, UUID> {

    List<ReservaLink> findByMembroIdOrderByCriadoEmAscIdAsc(UUID membroId);

    Optional<ReservaLink> findByIdAndMembroId(UUID id, UUID membroId);

    Optional<ReservaLink> findByCodigo(String codigo);
}
