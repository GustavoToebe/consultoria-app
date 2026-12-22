package br.com.treinos.api.exames;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}); a limpeza da anonimização leva a consultoria explícita. */
interface ExameRepository extends JpaRepository<Exame, UUID> {

    List<Exame> findByAlunoIdOrderByDataColetaDescCriadoEmDesc(UUID alunoId);

    Optional<Exame> findByIdAndAlunoId(UUID id, UUID alunoId);

    long countByAlunoId(UUID alunoId);

    /** Os laboratórios dos exames conferidos da consultoria (de um responsável, se vier), do mais usado ao menos usado (sugestão do formulário; nada do aluno sai junto). */
    @Query("select e.laboratorio from Exame e where e.laboratorio is not null and e.situacao = 'CONFERIDO' "
            + "and (:responsavelId is null or exists (select 1 from Aluno a where a.id = e.alunoId and a.responsavelId = :responsavelId)) "
            + "group by e.laboratorio order by count(e) desc, e.laboratorio")
    List<String> laboratoriosUsados(UUID responsavelId, Limit limite);

    // Sem clearAutomatically: roda no meio da anonimização e não pode desligar o aluno já travado do contexto.
    @Modifying(flushAutomatically = true)
    @Query("delete from Exame e where e.consultoriaId = :consultoriaId and e.alunoId = :alunoId")
    int apagarDoAluno(UUID consultoriaId, UUID alunoId);
}
