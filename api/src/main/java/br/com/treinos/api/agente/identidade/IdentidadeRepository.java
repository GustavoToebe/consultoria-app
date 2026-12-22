package br.com.treinos.api.agente.identidade;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface IdentidadeRepository extends JpaRepository<IdentidadeDoAgente, UUID> {

    /** A linha da consultoria do contexto ({@code @TenantId}). */
    @Query("select i from IdentidadeDoAgente i")
    Optional<IdentidadeDoAgente> daConsultoria();
}
