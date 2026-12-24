package br.com.treinos.api.treinoaovivo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface TreinoAoVivoRepository extends JpaRepository<TreinoAoVivo, UUID> {

    List<TreinoAoVivo> findByEncerradoFalseAndRecebidoEmAfter(Instant limite);
}
