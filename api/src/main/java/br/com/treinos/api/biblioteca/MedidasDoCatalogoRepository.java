package br.com.treinos.api.biblioteca;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

interface MedidasDoCatalogoRepository extends JpaRepository<MedidasDoCatalogo, UUID> {
    Optional<MedidasDoCatalogo> findByCatalogoAlimentoId(UUID catalogoAlimentoId);

    List<MedidasDoCatalogo> findAllByCatalogoAlimentoIdIn(Collection<UUID> catalogoAlimentoIds);
}
