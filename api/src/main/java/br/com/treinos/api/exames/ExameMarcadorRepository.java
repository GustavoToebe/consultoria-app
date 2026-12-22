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

    /** Nome e unidade dos exames conferidos da consultoria (de um responsável, se vier), do par mais usado ao menos usado (sugestão do formulário; nunca o valor). */
    @Query("select m.nome, m.unidade from ExameMarcador m join Exame e on e.id = m.exameId where e.situacao = 'CONFERIDO' "
            + "and (:responsavelId is null or exists (select 1 from Aluno a where a.id = e.alunoId and a.responsavelId = :responsavelId)) "
            + "group by m.nome, m.unidade order by count(m) desc, m.nome")
    List<Object[]> nomesUsados(UUID responsavelId, Limit limite);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.exameId = :exameId")
    int apagarDoExame(UUID exameId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ExameMarcador m where m.consultoriaId = :consultoriaId and m.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
