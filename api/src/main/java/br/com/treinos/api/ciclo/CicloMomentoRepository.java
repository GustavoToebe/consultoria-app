package br.com.treinos.api.ciclo;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface CicloMomentoRepository extends JpaRepository<CicloMomento, UUID> {

    List<CicloMomento> findByAlunoIdOrderByInicioDesc(UUID alunoId);

    @Modifying
    @Query("delete from CicloMomento m where m.alunoId = ?1")
    void apagarDoAluno(UUID alunoId);
}
