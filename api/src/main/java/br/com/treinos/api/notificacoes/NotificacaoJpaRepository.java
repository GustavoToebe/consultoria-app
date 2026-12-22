package br.com.treinos.api.notificacoes;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Leitura e "marcar como lida" dos avisos do sino, já filtrados pela consultoria ({@code @TenantId}); sempre com o usuário da sessão
 * explícito. {@code ocultos}: os tipos que a sessão não pode ver ({@code NotificacaoService}); nunca vazio.
 */
interface NotificacaoJpaRepository extends JpaRepository<Notificacao, UUID> {

    /** Cursor por ({@code criadaEm}, {@code id}): dois avisos com a mesma data (mesma transação) não se perdem entre páginas. */
    @Query("select n from Notificacao n where n.usuarioId = :usuarioId and n.tipo not in :ocultos and (n.criadaEm < :antes or (n.criadaEm = :antes and n.id < :antesId)) "
            + "order by n.criadaEm desc, n.id desc")
    List<Notificacao> recentes(UUID usuarioId, Collection<String> ocultos, Instant antes, UUID antesId, Pageable pagina);

    @Query("select count(n) from Notificacao n where n.usuarioId = :usuarioId and n.tipo not in :ocultos and n.lidaEm is null")
    long naoLidas(UUID usuarioId, Collection<String> ocultos);

    Optional<Notificacao> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    @Modifying
    @Query("update Notificacao n set n.lidaEm = :agora where n.id = :id and n.usuarioId = :usuarioId and n.lidaEm is null")
    int marcarLida(UUID id, UUID usuarioId, Instant agora);

    @Modifying
    @Query("update Notificacao n set n.lidaEm = null where n.id = :id and n.usuarioId = :usuarioId")
    int desmarcarLida(UUID id, UUID usuarioId);

    @Modifying
    @Query("update Notificacao n set n.lidaEm = :agora where n.usuarioId = :usuarioId and n.tipo not in :ocultos and n.lidaEm is null")
    int marcarTodas(UUID usuarioId, Collection<String> ocultos, Instant agora);
}
