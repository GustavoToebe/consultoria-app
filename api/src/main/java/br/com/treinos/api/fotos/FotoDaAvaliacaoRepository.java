package br.com.treinos.api.fotos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface FotoDaAvaliacaoRepository extends JpaRepository<FotoDaAvaliacao, UUID> {

    List<FotoDaAvaliacao> findByAlunoId(UUID alunoId);

    List<FotoDaAvaliacao> findByAvaliacaoId(UUID avaliacaoId);

    List<FotoDaAvaliacao> findByColetaId(UUID coletaId);

    long countByAlunoIdAndCriadaEmAfter(UUID alunoId, Instant desde);
}
