package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.UUID;

public interface AgenteConversaRepository extends JpaRepository<AgenteConversa, UUID> {

    /** Retenção: conversas paradas há mais que o prazo e já sem mensagem. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteConversa c where c.atualizadoEm < :limite"
            + " and not exists (select 1 from AgenteMensagem m where m.conversaId = c.id)")
    int apagarVaziasAntesDe(Instant limite);
}
