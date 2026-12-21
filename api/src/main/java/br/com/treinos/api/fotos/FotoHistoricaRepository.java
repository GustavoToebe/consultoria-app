package br.com.treinos.api.fotos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Métodos derivados: o {@code @TenantId} vale em todos. */
interface FotoHistoricaRepository extends JpaRepository<FotoHistorica, UUID> {

    /** Fotos vivas do aluno que entraram depois de {@code desde} (limite diário de quem sobe). */
    long countByAlunoIdAndCriadaEmAfter(UUID alunoId, Instant desde);

    List<FotoHistorica> findByAlunoId(UUID alunoId);

    List<FotoHistorica> findByAlunoIdOrderByDataDaFotoAscCriadaEmAsc(UUID alunoId);
}
