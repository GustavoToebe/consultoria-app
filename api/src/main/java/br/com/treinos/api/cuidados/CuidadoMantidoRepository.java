package br.com.treinos.api.cuidados;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface CuidadoMantidoRepository extends JpaRepository<CuidadoMantido, UUID> {

    List<CuidadoMantido> findByPlanoId(UUID planoId);

    List<CuidadoMantido> findByCuidadoIdInOrderByCriadoEmAsc(Collection<UUID> cuidadoIds);
}
