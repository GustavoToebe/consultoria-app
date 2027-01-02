package br.com.treinos.api.cuidados;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}); os ids de cuidado vêm sempre do aluno. */
public interface CuidadoEventoRepository extends JpaRepository<CuidadoEvento, UUID> {
    boolean existsByCuidadoIdInAndPedidoId(java.util.Collection<UUID> cuidadoIds, UUID pedidoId);

    long countByCuidadoId(UUID cuidadoId);


    List<CuidadoEvento> findByCuidadoIdInOrderByCriadoEmAsc(Collection<UUID> cuidadoIds);
}
