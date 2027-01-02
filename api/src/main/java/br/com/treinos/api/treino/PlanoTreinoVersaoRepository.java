package br.com.treinos.api.treino;

import br.com.treinos.api.planos.VersaoRepositorio;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PlanoTreinoVersaoRepository extends VersaoRepositorio<PlanoTreinoVersao> {

    /** A versão que cada aluno vê hoje: a liberada do plano ativo dele (no máximo um por aluno). */
    @Query("select v from PlanoTreinoVersao v, PlanoTreino p where v.planoId = p.id and v.numero = p.versaoLiberada "
            + "and p.ativo = true and p.arquivado = false and p.alunoId is not null")
    List<PlanoTreinoVersao> liberadasDosPlanosAtivos();

    List<PlanoTreinoVersao> findByPlanoIdIn(Collection<UUID> planoIds);

    /** A liberada e a última publicada de cada plano de aluno não arquivado (nomes sem ligação, item 52). */
    @Query("select v from PlanoTreinoVersao v, PlanoTreino p where v.planoId = p.id and p.arquivado = false "
            + "and p.alunoId is not null and (v.numero = p.versaoLiberada or v.numero = p.versaoPublicada)")
    List<PlanoTreinoVersao> atuaisDosPlanos();
}
