package br.com.treinos.api.dieta;

import br.com.treinos.api.planos.VersaoRepositorio;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface PlanoDietaVersaoRepository extends VersaoRepositorio<PlanoDietaVersao> {

    /** A versão que cada aluno vê hoje: a liberada do plano ativo dele (no máximo um por aluno). */
    @Query("select v from PlanoDietaVersao v, PlanoDieta p where v.planoId = p.id and v.numero = p.versaoLiberada "
            + "and p.ativo = true and p.arquivado = false and p.alunoId is not null")
    List<PlanoDietaVersao> liberadasDosPlanosAtivos();
}
