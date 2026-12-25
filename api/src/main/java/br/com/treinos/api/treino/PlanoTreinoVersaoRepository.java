package br.com.treinos.api.treino;

import br.com.treinos.api.planos.VersaoRepositorio;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface PlanoTreinoVersaoRepository extends VersaoRepositorio<PlanoTreinoVersao> {

    /** A versão que cada aluno vê hoje: a liberada do plano ativo dele (no máximo um por aluno). */
    @Query("select v from PlanoTreinoVersao v, PlanoTreino p where v.planoId = p.id and v.numero = p.versaoLiberada "
            + "and p.ativo = true and p.arquivado = false and p.alunoId is not null")
    List<PlanoTreinoVersao> liberadasDosPlanosAtivos();
}
