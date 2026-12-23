package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface AgenteMensagemRepository extends JpaRepository<AgenteMensagem, UUID> {

    List<AgenteMensagem> findByConversaIdOrderByCriadoEmAsc(UUID conversaId);

    List<AgenteMensagem> findByConversaIdInAndPapelOrderByCriadoEmAsc(java.util.Collection<UUID> conversaIds, String papel);

    /** Retenção: mensagens (e, em cascata, alterações) escritas antes do limite. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteMensagem m where m.criadoEm < :limite")
    void apagarAntesDe(Instant limite);
}
