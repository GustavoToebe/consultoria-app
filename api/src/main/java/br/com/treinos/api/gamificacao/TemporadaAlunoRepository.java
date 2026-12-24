package br.com.treinos.api.gamificacao;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TemporadaAlunoRepository extends JpaRepository<TemporadaAluno, UUID> {
    /** Da mais nova para a mais antiga. */
    List<TemporadaAluno> findByAlunoIdOrderByTemporadaDesc(UUID alunoId);

    Optional<TemporadaAluno> findByAlunoIdAndTemporada(UUID alunoId, int temporada);
}
