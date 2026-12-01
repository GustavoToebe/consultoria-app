package br.com.treinos.api.pagamentos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface AvisoDeAtrasoRepository extends JpaRepository<AvisoDeAtraso, UUID> {

    Optional<AvisoDeAtraso> findByCobrancaIdAndMarco(UUID cobrancaId, String marco);

    boolean existsByCobrancaIdAndMarco(UUID cobrancaId, String marco);

    /** Derivado (lê pelo tenant e remove): só o rearme do aviso prévio vencido usa. */
    void deleteByCobrancaIdAndMarco(UUID cobrancaId, String marco);
}
