package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteProposta.Situacao;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Do tenant atual ({@code @TenantId}); as mudanças de situação levam também o dono. */
public interface AgentePropostaRepository extends JpaRepository<AgenteProposta, UUID> {

    List<AgenteProposta> findByMensagemIdIn(Collection<UUID> mensagemIds);

    /** Avança só se ainda está numa das situações {@code de} e no prazo; 0 = outra requisição chegou antes, ou venceu. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AgenteProposta p set p.situacao = :para, p.versaoVista = :versaoVista where p.id = :id and p.usuarioId = :usuarioId "
            + "and p.situacao in :de and p.expiraEm > :agora")
    int avancar(UUID id, UUID usuarioId, Collection<Situacao> de, Situacao para, Long versaoVista, Instant agora);

    /** Encerra sem olhar o prazo (recusa, falha e fim da execução). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update AgenteProposta p set p.situacao = :para where p.id = :id and p.usuarioId = :usuarioId and p.situacao in :de")
    int encerrar(UUID id, UUID usuarioId, Collection<Situacao> de, Situacao para);
}
