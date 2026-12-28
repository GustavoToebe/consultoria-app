package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgenteAlteracaoRepository extends JpaRepository<AgenteAlteracao, UUID> {

    List<AgenteAlteracao> findByMensagemId(UUID mensagemId);

    List<AgenteAlteracao> findByCriadoEmAfterOrderByCriadoEmAsc(Instant desde);


    Optional<AgenteAlteracao> findByMensagemIdAndPlanoId(UUID mensagemId, UUID planoId);
}
