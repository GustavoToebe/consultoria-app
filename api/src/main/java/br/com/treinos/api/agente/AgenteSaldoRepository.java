package br.com.treinos.api.agente;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}): no máximo uma linha. */
public interface AgenteSaldoRepository extends JpaRepository<AgenteSaldo, UUID> {

    /** Trava a linha até o fim da transação: é o que serializa a reserva de créditos da consultoria. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from AgenteSaldo s")
    Optional<AgenteSaldo> daConsultoriaTravada();

    @Query("select s from AgenteSaldo s")
    Optional<AgenteSaldo> daConsultoria();
}
