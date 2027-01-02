package br.com.treinos.api.cuidados;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface CuidadoDispensaRepository extends JpaRepository<CuidadoDispensa, UUID> {

    List<CuidadoDispensa> findByPlanoId(UUID planoId);

    List<CuidadoDispensa> findByCuidadoIdInOrderByCriadoEmAsc(Collection<UUID> cuidadoIds);
}
