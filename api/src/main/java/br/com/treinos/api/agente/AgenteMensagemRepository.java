package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AgenteMensagemRepository extends JpaRepository<AgenteMensagem, UUID> {

    List<AgenteMensagem> findByConversaIdOrderByCriadoEmAsc(UUID conversaId);
}
