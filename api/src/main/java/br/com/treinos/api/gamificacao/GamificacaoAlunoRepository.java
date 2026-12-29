package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.comunidade.ExibicaoDoNome;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface GamificacaoAlunoRepository extends JpaRepository<GamificacaoAluno, UUID> {

    List<GamificacaoAluno> findByAlunoIdIn(Collection<UUID> alunoIds);

    /** Sem carregar a entidade (o motor a lê de novo, já com o aluno travado). */
    boolean existsByAlunoIdAndTemporada(UUID alunoId, Integer temporada);

    /** Os que a rotina diária confere (a consultoria sai do {@code @TenantId}). */
    @Query("select a.id from Aluno a where a.ativo = true and a.anonimizadoEm is null")
    List<UUID> alunosAtivos();

    /** Nas temporadas, também o inativo que ainda não teve a Pré-temporada apurada: o rank dele não se perde. */
    @Query("select a.id from Aluno a left join GamificacaoAluno g on g.alunoId = a.id where a.anonimizadoEm is null "
            + "and (a.ativo = true or (g.alunoId is not null and g.temporadaCalculadaEm is null))")
    List<UUID> alunosDaTemporada();

    /** Um aluno ativo com o que a explicação das regras conta; sem linha ainda, vale o começo (XP zero). */
    record NaExplicacao(UUID alunoId, String nome, LocalDate dataNascimento, Boolean perfilReservado, UUID usuarioId, Long xp,
                        Boolean foraDoRanking, Integer temporada, MotivoDoAcessoDesativado acessoDesativado, Instant rankingAvisadoEm) {
    }

    @Query("""
            select new br.com.treinos.api.gamificacao.GamificacaoAlunoRepository$NaExplicacao(a.id, a.nome, a.dataNascimento,
                a.perfilReservado, a.usuarioId, coalesce(g.xpTotal, 0L), coalesce(g.foraDoRanking, false), g.temporada,
                a.acessoDesativadoMotivo, g.rankingAvisadoEm)
            from Aluno a left join GamificacaoAluno g on g.alunoId = a.id
            where a.ativo = true and a.anonimizadoEm is null
            order by a.nome, a.id
            """)
    List<NaExplicacao> alunosNaExplicacao();

    /**
     * Quem tem acesso, não saiu do ranking, somou XP no período e já viu o aviso (ou é {@code quemOlha}), com o que decide o nome
     * e a elegibilidade.
     */
    record NoPeriodo(UUID alunoId, UUID usuarioId, String nome, String apelido, ExibicaoDoNome exibicaoDoNome,
                     LocalDate dataNascimento, Boolean perfilReservado, Long pontos) {
    }

    @Query("""
            select new br.com.treinos.api.gamificacao.GamificacaoAlunoRepository$NoPeriodo(a.id, a.usuarioId, a.nome, a.apelido,
                a.exibicaoDoNome, a.dataNascimento, a.perfilReservado, sum(x.pontos))
            from XpLancamento x join Aluno a on a.id = x.alunoId left join GamificacaoAluno g on g.alunoId = a.id
            where x.data between :de and :ate and coalesce(g.foraDoRanking, false) = false
                and a.usuarioId is not null and a.acessoDesativadoMotivo is null and a.ativo = true and a.anonimizadoEm is null
                and (g.rankingAvisadoEm is not null or a.id = :quemOlha)
            group by a.id, a.usuarioId, a.nome, a.apelido, a.exibicaoDoNome, a.dataNascimento, a.perfilReservado
            having sum(x.pontos) > 0
            """)
    List<NoPeriodo> rankingDoPeriodo(LocalDate de, LocalDate ate, UUID quemOlha);
}
