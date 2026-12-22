package br.com.treinos.api.dieta;

import br.com.treinos.api.planos.PlanoRepositorio;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface PlanoDietaRepository extends PlanoRepositorio<PlanoDieta> {

    /** O objetivo gravado no rascunho (JSON), sem espaço nas pontas. */
    String OBJETIVO = "trim(cast(function('jsonb_extract_path_text', p.rascunho, 'objetivo') as string))";

    /**
     * Objetivos já escritos nas dietas dos alunos da consultoria (o {@code @TenantId} filtra as duas entidades), os mais usados
     * primeiro, sem repetir por maiúscula ou espaço. {@code responsavelId} nulo = todos os alunos; com ele, só os do responsável
     * (trava "só os próprios alunos").
     */
    @Query("select min(" + OBJETIVO + ") from PlanoDieta p join Aluno a on a.id = p.alunoId "
            + "where (:responsavelId is null or a.responsavelId = :responsavelId) and " + OBJETIVO + " <> '' "
            + "group by lower(" + OBJETIVO + ") order by count(*) desc, min(" + OBJETIVO + ")")
    List<String> objetivosUsados(UUID responsavelId, Limit limite);
}
