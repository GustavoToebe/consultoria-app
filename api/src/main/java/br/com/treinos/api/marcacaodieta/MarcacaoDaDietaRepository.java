package br.com.treinos.api.marcacaodieta;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Leituras da marcação do dia. Já filtradas pela consultoria ({@code @TenantId}); sempre com o aluno explícito. */
public interface MarcacaoDaDietaRepository extends JpaRepository<MarcacaoDaDieta, UUID> {

    List<MarcacaoDaDieta> findByAlunoIdAndDataBetweenOrderByDataDesc(UUID alunoId, LocalDate de, LocalDate ate);
}
