package br.com.treinos.api.pagamentos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Os alunos de cada plano comercial: a contagem do "N ativos" da tabela de planos e o filtro {@code planoComercial} da lista de
 * alunos ({@code GET /alunos}). Mora aqui porque fora de {@code pagamentos/} ninguém lê a contratação (regra do
 * {@code ArquiteturaTest}). Aluno do plano = contratação {@code ATIVA} no plano, de aluno ativo e não anonimizado: a mesma regra
 * nos dois lados, para o número da tabela bater com o total da lista filtrada (que já é de alunos ativos por padrão). Só leitura.
 */
@Component
public class AlunosDoPlanoComercial {

    /** Plano e quantos alunos ativos ele tem; plano ausente da resposta = nenhum (a consulta rodou e não achou). */
    public record Contagem(UUID planoId, long alunosAtivos) {}

    private final EntityManager em;

    AlunosDoPlanoComercial(EntityManager em) {
        this.em = em;
    }

    /** {@code exists} de uma contratação ATIVA do aluno da raiz em algum destes planos (OU entre eles). */
    public static Predicate temContratacaoAtiva(Root<Aluno> aluno, CriteriaQuery<?> query, CriteriaBuilder cb, Set<UUID> planos) {
        Subquery<UUID> sub = query.subquery(UUID.class);
        Root<ContratacaoAluno> c = sub.from(ContratacaoAluno.class);
        return cb.exists(sub.select(c.get("id")).where(cb.equal(c.get("consultoriaId"), aluno.get("consultoriaId")),
                cb.equal(c.get("alunoId"), aluno.get("id")), cb.equal(c.get("situacao"), ContratacaoAluno.Situacao.ATIVA),
                c.get("planoComercialId").in(planos)));
    }

    /** Plano de outra consultoria ou inexistente = 404 (arquivado conta como existente). */
    @Transactional(readOnly = true)
    public void exigirExistem(Set<UUID> ids) {
        if (ids.isEmpty()) return;
        long existentes = em.createQuery("select count(p) from PlanoComercial p where p.id in :ids", Long.class)
                .setParameter("ids", ids).getSingleResult();
        if (existentes != ids.size()) throw new NaoEncontradoException("Plano comercial não encontrado.");
    }

    /**
     * Alunos ativos por plano, numa consulta só. Com a trava "só os próprios alunos", conta só os de quem pede, como a lista que
     * o número abre.
     */
    @Transactional(readOnly = true)
    public List<Contagem> contar() {
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return em.createQuery("select c.planoComercialId, count(distinct a.id) from ContratacaoAluno c "
                        + "join Aluno a on a.id = c.alunoId and a.consultoriaId = c.consultoriaId "
                        + "where c.situacao = :ativa and a.ativo = true and a.anonimizadoEm is null "
                        + "and (:travado is null or a.responsavelId = :travado) group by c.planoComercialId", Object[].class)
                .setParameter("ativa", ContratacaoAluno.Situacao.ATIVA)
                .setParameter("travado", travado)
                .getResultList().stream()
                .map(l -> new Contagem((UUID) l[0], (Long) l[1]))
                .toList();
    }
}
