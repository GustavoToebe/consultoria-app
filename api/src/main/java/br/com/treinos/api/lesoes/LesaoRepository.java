package br.com.treinos.api.lesoes;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.UUID;

/** Já filtrado pela consultoria ({@code @TenantId}). */
public interface LesaoRepository extends JpaRepository<LesaoAluno, UUID> {

    @Modifying
    @Query("delete from LesaoAluno l where l.alunoId = :alunoId")
    void apagarDoAluno(UUID alunoId);
}
