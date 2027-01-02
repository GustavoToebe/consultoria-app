package br.com.treinos.api.ligacoes;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface LigacaoDeExercicioRepository extends JpaRepository<LigacaoDeExercicio, UUID> {

    List<LigacaoDeExercicio> findByPlanoIdIn(Collection<UUID> planoIds);

    List<LigacaoDeExercicio> findByAlunoIdIn(Collection<UUID> alunoIds);

    List<LigacaoDeExercicio> findByDesfeitaEmIsNull();
}
