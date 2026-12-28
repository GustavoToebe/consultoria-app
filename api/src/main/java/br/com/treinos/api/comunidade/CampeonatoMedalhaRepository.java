package br.com.treinos.api.comunidade;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface CampeonatoMedalhaRepository extends JpaRepository<CampeonatoMedalha, UUID> {

    List<CampeonatoMedalha> findByAlunoIdOrderByDataDescTituloAsc(UUID alunoId);
}
