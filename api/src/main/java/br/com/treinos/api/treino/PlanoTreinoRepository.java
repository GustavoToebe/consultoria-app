package br.com.treinos.api.treino;

import br.com.treinos.api.planos.PlanoRepositorio;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PlanoTreinoRepository extends PlanoRepositorio<PlanoTreino> {

    /** Quando o aluno recebeu o primeiro treino publicado (a versão mais antiga de qualquer plano de treino dele). */
    List<PlanoTreino> findByAlunoIdIsNotNull();

    record PrimeiraPublicacao(UUID alunoId, Instant publicadoEm) {
    }

    @Query("select new br.com.treinos.api.treino.PlanoTreinoRepository$PrimeiraPublicacao(p.alunoId, min(v.publicadoEm)) "
            + "from PlanoTreinoVersao v join PlanoTreino p on p.id = v.planoId where p.alunoId in :alunoIds group by p.alunoId")
    List<PrimeiraPublicacao> primeiraPublicacao(Collection<UUID> alunoIds);
}
