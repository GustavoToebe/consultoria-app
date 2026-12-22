package br.com.treinos.api.agente.identidade;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PreferenciaRepository extends JpaRepository<PreferenciaDoAgente, UUID> {

    List<PreferenciaDoAgente> findAllByOrderByCriadoEmAsc();

    Optional<PreferenciaDoAgente> findByTextoNormalizado(String textoNormalizado);
}
