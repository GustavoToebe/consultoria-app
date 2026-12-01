package br.com.treinos.api.pagamentos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.tenant.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * O atraso dos alunos para a lista de alunos ({@code GET /alunos}: {@code emAtraso}, {@code ordem=ATRASO} e {@code diasDeAtraso}).
 * Mora aqui porque fora de {@code pagamentos/} ninguém lê a cobrança (regra do {@code ArquiteturaTest}); a superfície pública só fala
 * de {@link Aluno}, datas e números. Vencida = {@code ABERTA} com vencimento anterior a hoje (Brasília, quem chama passa o dia);
 * paga, cancelada, estornada, contestada e renegociada não contam. Só leitura: nada aqui decide acesso do aluno.
 */
@Component
public class AtrasoDosAlunos {

    private final EntityManager em;

    AtrasoDosAlunos(EntityManager em) {
        this.em = em;
    }

    /** {@code exists} de uma cobrança vencida do aluno da raiz; serve à consulta da página e à de contagem. */
    public static Predicate temVencida(Root<Aluno> aluno, CriteriaQuery<?> query, CriteriaBuilder cb, LocalDate hoje) {
        Subquery<UUID> sub = query.subquery(UUID.class);
        Root<CobrancaAluno> c = sub.from(CobrancaAluno.class);
        return cb.exists(sub.select(c.get("id")).where(vencidaDo(aluno, c, cb, hoje)));
    }

    /**
     * O vencimento mais antigo entre as vencidas do aluno da raiz (nulo sem nenhuma), para ordenar do maior atraso ao menor. Cada
     * chamada cria uma subconsulta nova (não reaproveitar a mesma no WHERE e no ORDER BY).
     */
    public static Expression<LocalDate> maisAntigaVencida(Root<Aluno> aluno, CriteriaQuery<?> query, CriteriaBuilder cb, LocalDate hoje) {
        Subquery<LocalDate> sub = query.subquery(LocalDate.class);
        Root<CobrancaAluno> c = sub.from(CobrancaAluno.class);
        return sub.select(cb.least(c.<LocalDate>get("vencimento"))).where(vencidaDo(aluno, c, cb, hoje));
    }

    private static Predicate vencidaDo(Root<Aluno> aluno, Root<CobrancaAluno> c, CriteriaBuilder cb, LocalDate hoje) {
        return cb.and(cb.equal(c.get("consultoriaId"), aluno.get("consultoriaId")), cb.equal(c.get("alunoId"), aluno.get("id")),
                cb.equal(c.get("situacao"), CobrancaAluno.Situacao.ABERTA), cb.lessThan(c.<LocalDate>get("vencimento"), hoje));
    }

    /** Aluno → maior atraso em dias (hoje − vencimento da vencida mais antiga), numa consulta só; quem não tem vencida fica fora. */
    public Map<UUID, Integer> maiorAtraso(Collection<UUID> alunoIds, LocalDate hoje) {
        Map<UUID, Integer> dias = new HashMap<>();
        if (alunoIds.isEmpty()) return dias;
        em.createQuery("select c.alunoId, min(c.vencimento) from CobrancaAluno c where c.consultoriaId = :consultoria "
                        + "and c.alunoId in :ids and c.situacao = :aberta and c.vencimento < :hoje group by c.alunoId", Object[].class)
                .setParameter("consultoria", TenantContext.get())
                .setParameter("ids", alunoIds)
                .setParameter("aberta", CobrancaAluno.Situacao.ABERTA)
                .setParameter("hoje", hoje)
                .getResultList()
                .forEach(l -> dias.put((UUID) l[0], (int) ChronoUnit.DAYS.between((LocalDate) l[1], hoje)));
        return dias;
    }
}
