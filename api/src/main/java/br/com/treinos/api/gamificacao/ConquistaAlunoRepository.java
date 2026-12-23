package br.com.treinos.api.gamificacao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface ConquistaAlunoRepository extends JpaRepository<ConquistaAluno, UUID> {
    /** Da mais nova para a mais antiga; no mesmo instante, pela chave (sem isso o banco devolve em qualquer ordem). */
    @Query("select c from ConquistaAluno c where c.alunoId = ?1 order by c.conquistadaEm desc, c.tipo")
    List<ConquistaAluno> findByAlunoIdOrderByConquistadaEmDesc(UUID alunoId);
}
