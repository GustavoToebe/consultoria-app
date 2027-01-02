package br.com.treinos.api.agente;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgenteConversaRepository extends JpaRepository<AgenteConversa, UUID> {

    /** Só as da pessoa e com mensagem, as usadas por último primeiro. Do tenant atual. */
    @Query("select c from AgenteConversa c where c.usuarioId = :usuarioId"
            + " and exists (select 1 from AgenteMensagem m where m.conversaId = c.id) order by c.atualizadoEm desc, c.id")
    List<AgenteConversa> doUsuario(UUID usuarioId, Limit limite);

    /**
     * Pega o turno da conversa (um por vez por conversa e por pessoa; para valer entre conversas, trave a linha da pessoa antes,
     * na mesma transação), do tenant atual. Vazio = já há turno em andamento (ou a conversa não é da pessoa:
     * confira o 404 antes). O valor devolvido é a chave para {@link #soltarTurno}, num {@code finally}. A {@code duracao} passa do
     * tempo limite do turno, porque depois dela outro pedido toma a trava.
     */
    default Optional<Instant> pegarTurno(UUID conversaId, UUID usuarioId, Instant agora, Duration duracao) {
        Instant ate = agora.plus(duracao).truncatedTo(ChronoUnit.MICROS); // a precisão do banco, para soltar achar o mesmo valor
        return ocuparTurno(conversaId, usuarioId, agora, ate) == 1 ? Optional.of(ate) : Optional.empty();
    }

    /** Use {@link #pegarTurno}. Um UPDATE condicional só: dois pedidos simultâneos não passam os dois. */
    @Transactional
    @Modifying
    @Query("update AgenteConversa c set c.turnoAte = :ate where c.id = :conversaId and c.usuarioId = :usuarioId"
            + " and (c.turnoAte is null or c.turnoAte <= :agora)"
            + " and not exists (select 1 from AgenteConversa o where o.usuarioId = :usuarioId and o.turnoAte > :agora)")
    int ocuparTurno(UUID conversaId, UUID usuarioId, Instant agora, Instant ate);

    /** Solta o turno que {@link #pegarTurno} devolveu; se ele venceu e outro pedido tomou a trava, não mexe nela. */
    @Transactional
    @Modifying
    @Query("update AgenteConversa c set c.turnoAte = null where c.id = :conversaId and c.turnoAte = :ate")
    void soltarTurno(UUID conversaId, Instant ate);

    /** O botão Parar: vale para o turno daquele pedido, mesmo que ele ainda não tenha aberto. Do tenant atual. */
    @Transactional
    @Modifying
    @Query("update AgenteConversa c set c.pararPedidoId = :pedidoId where c.id = :conversaId")
    void pedirParada(UUID conversaId, UUID pedidoId);

    @Query("select count(c) from AgenteConversa c where c.id = :conversaId and c.pararPedidoId = :pedidoId")
    long paradasPedidas(UUID conversaId, UUID pedidoId);

    /** Fim do turno: uma nova tentativa com o mesmo id não pode nascer parada. */
    @Transactional
    @Modifying
    @Query("update AgenteConversa c set c.pararPedidoId = null where c.id = :conversaId and c.pararPedidoId = :pedidoId")
    void esquecerParada(UUID conversaId, UUID pedidoId);

    /** Retenção: conversas paradas há mais que o prazo e já sem mensagem. Do tenant atual. */
    @Modifying
    @Query("delete from AgenteConversa c where c.atualizadoEm < :limite"
            + " and not exists (select 1 from AgenteMensagem m where m.conversaId = c.id)")
    int apagarVaziasAntesDe(Instant limite);
}
