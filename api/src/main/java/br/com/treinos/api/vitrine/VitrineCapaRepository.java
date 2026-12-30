package br.com.treinos.api.vitrine;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** A capa da consultoria da sessão ({@code @TenantId}: no máximo uma linha). */
interface VitrineCapaRepository extends JpaRepository<VitrineCapa, UUID> {

    @Query("select c from VitrineCapa c")
    Optional<VitrineCapa> daConsultoria();

    /** Desde quando, sem carregar os bytes; vazio sem capa. */
    @Query("select c.atualizadaEm from VitrineCapa c")
    Optional<Instant> atualizadaEm();
}
