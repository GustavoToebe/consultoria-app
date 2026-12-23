package br.com.treinos.api.agente;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface AgenteConversaRepository extends JpaRepository<AgenteConversa, UUID> {

    /** Só as da pessoa e com mensagem, as usadas por último primeiro. Do tenant atual. */
    @Query("select c from AgenteConversa c where c.usuarioId = :usuarioId"
            + " and exists (select 1 from AgenteMensagem m where m.conversaId = c.id) order by c.atualizadoEm desc, c.id")
    List<AgenteConversa> doUsuario(UUID usuarioId, Limit limite);

    /** Retenção: conversas paradas há mais que o prazo e já sem mensagem. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteConversa c where c.atualizadoEm < :limite"
            + " and not exists (select 1 from AgenteMensagem m where m.conversaId = c.id)")
    int apagarVaziasAntesDe(Instant limite);
}
