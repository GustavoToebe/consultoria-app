package br.com.treinos.api.exames;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
interface ExameMarcadorRepository extends JpaRepository<ExameMarcador, UUID> {

    List<ExameMarcador> findByAlunoIdOrderByOrdemAsc(UUID alunoId);

    List<ExameMarcador> findByExameIdOrderByOrdemAsc(UUID exameId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.exameId = :exameId")
    int apagarDoExame(UUID exameId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.consultoriaId = :consultoriaId and m.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
