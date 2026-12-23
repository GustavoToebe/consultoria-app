package br.com.treinos.api.comunidade;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface ComunidadeDesafioParticipanteRepository extends JpaRepository<ComunidadeDesafioParticipante, UUID> {

    List<ComunidadeDesafioParticipante> findByDesafioIdIn(Collection<UUID> desafioIds);

    Optional<ComunidadeDesafioParticipante> findByDesafioIdAndAlunoId(UUID desafioId, UUID alunoId);

    List<ComunidadeDesafioParticipante> findByAlunoIdOrderByAderiuEmDesc(UUID alunoId);
}
