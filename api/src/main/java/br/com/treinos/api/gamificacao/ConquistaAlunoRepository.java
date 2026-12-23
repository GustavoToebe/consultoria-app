package br.com.treinos.api.gamificacao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface ConquistaAlunoRepository extends JpaRepository<ConquistaAluno, UUID> {
    /** Da mais nova para a mais antiga; no mesmo instante, pela chave (sem isso o banco devolve em qualquer ordem). */
    @Query("select c from ConquistaAluno c where c.alunoId = ?1 order by c.conquistadaEm desc, c.tipo")
    List<ConquistaAluno> findByAlunoIdOrderByConquistadaEmDesc(UUID alunoId);

    record Ganharam(String tipo, Long alunos) {
    }

    /** Quantos destes alunos têm cada emblema, numa consulta só. */
    @Query("select new br.com.treinos.api.gamificacao.ConquistaAlunoRepository$Ganharam(c.tipo, count(distinct c.alunoId)) "
            + "from ConquistaAluno c where c.alunoId in ?1 group by c.tipo")
    List<Ganharam> quantosGanharam(Collection<UUID> alunoIds);
}
