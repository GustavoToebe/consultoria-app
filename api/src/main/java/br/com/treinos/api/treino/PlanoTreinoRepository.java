package br.com.treinos.api.treino;

import br.com.treinos.api.planos.PlanoRepositorio;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PlanoTreinoRepository extends PlanoRepositorio<PlanoTreino> {

    /** Quando o aluno recebeu o primeiro treino publicado (a versão mais antiga de qualquer plano de treino dele). */
    List<PlanoTreino> findByAlunoIdIsNotNull();

    /** O editor aberto antes de desfazer uma ligação (item 52) ainda tem o id: com a versão nova, o salvar dele vira 409. */
    @Modifying
    @Query("update PlanoTreino p set p.versao = p.versao + 1 where p.consultoriaId = :consultoriaId and p.id in :ids")
    void subirVersao(UUID consultoriaId, Collection<UUID> ids);

    record PrimeiraPublicacao(UUID alunoId, Instant publicadoEm) {
    }

    @Query("select new br.com.treinos.api.treino.PlanoTreinoRepository$PrimeiraPublicacao(p.alunoId, min(v.publicadoEm)) "
            + "from PlanoTreinoVersao v join PlanoTreino p on p.id = v.planoId where p.alunoId in :alunoIds group by p.alunoId")
    List<PrimeiraPublicacao> primeiraPublicacao(Collection<UUID> alunoIds);
}
