package br.com.treinos.api.notificacoes;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Leitura e "marcar como lida" dos avisos do sino, já filtrados pela consultoria ({@code @TenantId}); sempre com o usuário da sessão explícito. */
interface NotificacaoJpaRepository extends JpaRepository<Notificacao, UUID> {

    @Query("select n from Notificacao n where n.usuarioId = :usuarioId and n.criadaEm < :antes order by n.criadaEm desc, n.id desc")
    List<Notificacao> recentes(UUID usuarioId, Instant antes, Pageable pagina);

    @Query("select count(n) from Notificacao n where n.usuarioId = :usuarioId and n.lidaEm is null")
    long naoLidas(UUID usuarioId);

    Optional<Notificacao> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    @Modifying
    @Query("update Notificacao n set n.lidaEm = :agora where n.id = :id and n.usuarioId = :usuarioId and n.lidaEm is null")
    int marcarLida(UUID id, UUID usuarioId, Instant agora);

    @Modifying
    @Query("update Notificacao n set n.lidaEm = :agora where n.usuarioId = :usuarioId and n.lidaEm is null")
    int marcarTodas(UUID usuarioId, Instant agora);
}
