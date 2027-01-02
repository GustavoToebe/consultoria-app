package br.com.treinos.api.agente;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PropostaDePlanoRepository extends JpaRepository<PropostaDePlano, UUID> {

    List<PropostaDePlano> findByMensagemIdIn(Collection<UUID> mensagemIds);

    Optional<PropostaDePlano> findByIdAndUsuarioId(UUID id, UUID usuarioId);

    List<PropostaDePlano> findBySituacaoAndDecididaEmAfter(PropostaDePlano.Situacao situacao, Instant desde);

    List<PropostaDePlano> findBySituacaoAndExpiraEmBefore(PropostaDePlano.Situacao situacao, Instant agora);

    /** Trava a linha até o fim da transação: confirmar e recusar ao mesmo tempo, ou duas vezes, andam em fila. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PropostaDePlano p where p.id = :id and p.usuarioId = :usuarioId")
    Optional<PropostaDePlano> travar(UUID id, UUID usuarioId);
}
