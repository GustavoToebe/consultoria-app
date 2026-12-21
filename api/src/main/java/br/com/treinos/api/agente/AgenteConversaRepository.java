package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.UUID;

public interface AgenteConversaRepository extends JpaRepository<AgenteConversa, UUID> {

    /** Retenção: conversas (e, em cascata, mensagens e alterações) paradas há mais que o prazo. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteConversa c where c.atualizadoEm < :limite")
    int apagarAntesDe(Instant limite);
}
