package br.com.treinos.api.exames;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
interface ExameMarcadorRepository extends JpaRepository<ExameMarcador, UUID> {

    List<ExameMarcador> findByAlunoIdOrderByOrdemAsc(UUID alunoId);

    List<ExameMarcador> findByExameIdOrderByOrdemAsc(UUID exameId);

    /** Nome e unidade já escritos na consultoria, do par mais usado ao menos usado (sugestão do formulário; nunca o valor). */
    @Query("select m.nome, m.unidade from ExameMarcador m group by m.nome, m.unidade order by count(m) desc, m.nome")
    List<Object[]> nomesUsados(Limit limite);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.exameId = :exameId")
    int apagarDoExame(UUID exameId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.consultoriaId = :consultoriaId and m.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
