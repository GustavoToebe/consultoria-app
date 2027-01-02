package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgenteMensagemRepository extends JpaRepository<AgenteMensagem, UUID> {

    List<AgenteMensagem> findByConversaIdOrderByCriadoEmAsc(UUID conversaId);

    List<AgenteMensagem> findByConversaIdInAndPapelOrderByCriadoEmAsc(java.util.Collection<UUID> conversaIds, String papel);

    boolean existsByReservaCicloNotNullAndCriadoEmBefore(Instant limite);

    /** A resposta de um envio já feito nesta conversa. Quem chama tem o turno: não há dois envios do mesmo id ao mesmo tempo. */
    Optional<AgenteMensagem> findByConversaIdAndPedidoId(UUID conversaId, UUID pedidoId);

    /** Respostas de turno vencido que ficaram com a reserva. shortcut: sem índice (90 dias por consultoria). */
    @Query("select m from AgenteMensagem m where m.reservaCiclo is not null and m.criadoEm < :limite")
    List<AgenteMensagem> comReservaAntesDe(Instant limite);

    /** Quantas respostas desta pessoa foram recusadas por abuso desde o instante. Do tenant atual. */
    @Query("select count(m) from AgenteMensagem m, AgenteConversa c where c.id = m.conversaId and c.usuarioId = :usuarioId "
            + "and m.resultado = br.com.treinos.api.agente.AgenteMensagem.Resultado.ABUSO and m.criadoEm > :desde")
    long abusosDesde(UUID usuarioId, Instant desde);

    /** Retenção: mensagens (e, em cascata, alterações) escritas antes do limite. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteMensagem m where m.criadoEm < :limite")
    void apagarAntesDe(Instant limite);
}
