package br.com.treinos.api.avaliacoes;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface ColetaDeAvaliacaoRepository extends JpaRepository<ColetaDeAvaliacao, UUID> {

    List<ColetaDeAvaliacao> findByAlunoIdOrderByCriadoEmDesc(UUID alunoId);

    Optional<ColetaDeAvaliacao> findByAlunoIdAndSituacaoIn(UUID alunoId, Collection<ColetaDeAvaliacao.Situacao> situacoes);

    List<ColetaDeAvaliacao> findByAvaliacaoId(UUID avaliacaoId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ColetaDeAvaliacao c where c.id = :id")
    Optional<ColetaDeAvaliacao> buscarParaAlterar(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ColetaDeAvaliacao c where c.codigoHash = :hash")
    Optional<ColetaDeAvaliacao> buscarPorCodigoParaAlterar(String hash);
}
