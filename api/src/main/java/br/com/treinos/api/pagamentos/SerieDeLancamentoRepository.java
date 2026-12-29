package br.com.treinos.api.pagamentos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SerieDeLancamentoRepository extends JpaRepository<SerieDeLancamento, UUID> {

    /** Serializa a rotina, a criação da próxima e a exclusão: nunca duas vezes o mesmo número. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SerieDeLancamento s where s.id = :id")
    Optional<SerieDeLancamento> travar(UUID id);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update SerieDeLancamento s set s.contaId = null, s.versao = s.versao + 1 "
            + "where s.consultoriaId = :consultoriaId and s.contaId = :contaId and s.encerradaEm is null")
    void tirarConta(UUID consultoriaId, UUID contaId);

    @Query("select s.id from SerieDeLancamento s where s.encerradaEm is null "
            + "and (s.parcelas is null or s.ultimoNumero < s.parcelas)")
    List<UUID> idsQueContinuam();
}
