package br.com.treinos.api.atualizacoes;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Optional;
import java.util.List;
import java.util.UUID;
public interface AtualizacaoRepository extends JpaRepository<Atualizacao, UUID> {
    Optional<Atualizacao> findByPastaId(UUID pastaId);
    List<Atualizacao> findByAlunoIdOrderByDataAtualizacaoDesc(UUID alunoId);
    List<Atualizacao> findAllByOrderByDataAtualizacaoDesc();
    /**
     * Alunos ativos do escopo ("Meus alunos" quando há responsável) com acesso ao app ({@code usuarioId} não nulo: quem não
     * tem acesso nunca envia atualização, então fica fora da lista, das abas e do Início) que têm pasta vigente, com a
     * atualização da pasta se já existir. Pasta vigente = a do treino ativo ou, sem ela, a da dieta ativa (mesma regra de {@code pastaAtiva}).
     * JPQL: o {@code @TenantId} vale em todas as entidades. A fase é calculada em Java por {@link RegrasAtualizacao}.
     */
    @Query("select new br.com.treinos.api.atualizacoes.LinhaAtualizacao(a.id, a.nome, p.id, p.fim, u.id, "
            + "u.dataAtualizacao, u.atrasoAte, u.estado, a.responsavelId) from Aluno a "
            + "left join PlanoTreino t on t.alunoId = a.id and t.ativo = true "
            + "left join PlanoDieta d on d.alunoId = a.id and d.ativo = true "
            + "join PastaPlano p on p.id = coalesce(t.pastaId, d.pastaId) and p.alunoId = a.id "
            + "and p.arquivado = false and p.fim is not null "
            + "left join Atualizacao u on u.pastaId = p.id "
            + "where a.ativo = true and a.usuarioId is not null "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) order by a.nome asc")
    List<LinhaAtualizacao> linhasDoPainel(UUID responsavelId);

    /** Como {@link #linhasDoPainel}, só para os alunos de uma página da lista de alunos (sem filtro de responsável e, de propósito, também com os sem acesso: a fase mostrada na ficha não some). */
    @Query("select new br.com.treinos.api.atualizacoes.LinhaAtualizacao(a.id, a.nome, p.id, p.fim, u.id, "
            + "u.dataAtualizacao, u.atrasoAte, u.estado, a.responsavelId) from Aluno a "
            + "left join PlanoTreino t on t.alunoId = a.id and t.ativo = true "
            + "left join PlanoDieta d on d.alunoId = a.id and d.ativo = true "
            + "join PastaPlano p on p.id = coalesce(t.pastaId, d.pastaId) and p.alunoId = a.id "
            + "and p.arquivado = false and p.fim is not null "
            + "left join Atualizacao u on u.pastaId = p.id "
            + "where a.ativo = true and a.id in :alunoIds order by a.nome asc")
    List<LinhaAtualizacao> linhasDosAlunos(Collection<UUID> alunoIds);

    /**
     * "Para revisar" é uma regra só (10/12): toda atualização ENVIADA de aluno ativo, de qualquer pasta (a vigente e as
     * anteriores), uma linha por atualização. Sem exigir acesso ao app, como os Números. {@code pastaAnterior}: a pasta da
     * atualização não é a vigente (a do treino ativo ou, sem ele, a da dieta ativa; sem plano ativo, toda pasta é anterior).
     */
    String ENVIADAS = "select new br.com.treinos.api.atualizacoes.LinhaAtualizacao(a.id, a.nome, p.id, p.fim, u.id, "
            + "u.dataAtualizacao, u.atrasoAte, u.estado, a.responsavelId, "
            + "case when p.id = coalesce(t.pastaId, d.pastaId) then false else true end) from Atualizacao u "
            + "join Aluno a on a.id = u.alunoId join PastaPlano p on p.id = u.pastaId "
            + "left join PlanoTreino t on t.alunoId = a.id and t.ativo = true "
            + "left join PlanoDieta d on d.alunoId = a.id and d.ativo = true "
            + "where u.estado = 'ENVIADA' and a.ativo = true ";

    /** {@link #ENVIADAS} do escopo ({@code responsavelId} nulo = todos): fila, contagens, painel e Números. */
    @Query(ENVIADAS + "and (:responsavelId is null or a.responsavelId = :responsavelId) order by a.nome asc, u.dataAtualizacao asc")
    List<LinhaAtualizacao> enviadas(UUID responsavelId);

    /** {@link #ENVIADAS} de uma página da lista de alunos, a mais antiga primeiro. */
    @Query(ENVIADAS + "and a.id in :alunoIds order by u.dataAtualizacao asc")
    List<LinhaAtualizacao> enviadasDosAlunos(Collection<UUID> alunoIds);

    /**
     * Atualizações enviadas ou revisadas do aluno com as respostas e o conteúdo da versão respondida, da mais recente
     * para a mais antiga, numa consulta só (evolução das respostas). JPQL: o {@code @TenantId} vale nas duas entidades.
     */
    @Query("select new br.com.treinos.api.atualizacoes.LinhaEvolucao(a.id, a.dataAtualizacao, a.respostas, v.conteudo) "
            + "from Atualizacao a join QuestionarioVersao v on v.id = a.questionarioVersaoId "
            + "where a.alunoId = :alunoId and a.estado in ('ENVIADA', 'REVISADA') "
            + "order by a.dataAtualizacao desc, a.enviadaEm desc")
    List<LinhaEvolucao> linhasDaEvolucao(UUID alunoId, Pageable pagina);

    /**
     * A atualização anterior das regras de atenção, a mesma de {@code atualizacaoAnterior} do app ({@code mudancasDaAtualizacao.ts}):
     * enviada ou revisada, data estritamente menor, a de data mais recente e, na mesma data, a de envio mais recente. Peça uma linha.
     */
    @Query("select new br.com.treinos.api.atualizacoes.LinhaEvolucao(a.id, a.dataAtualizacao, a.respostas, v.conteudo) "
            + "from Atualizacao a join QuestionarioVersao v on v.id = a.questionarioVersaoId "
            + "where a.alunoId = :alunoId and a.estado in ('ENVIADA', 'REVISADA') and a.enviadaEm is not null "
            + "and a.dataAtualizacao < :data order by a.dataAtualizacao desc, a.enviadaEm desc")
    List<LinhaEvolucao> anteriores(UUID alunoId, LocalDate data, Pageable pagina);

    /**
     * A data da atualização acompanha o fim da pasta enquanto ela estiver ABERTA; enviada ou revisada não muda.
     * Update condicional (não carrega a entidade), para não disputar a versão com o envio do aluno.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Atualizacao a set a.dataAtualizacao = :fim where a.pastaId = :pastaId and a.estado = 'ABERTA'")
    int moverDataDaAberta(UUID pastaId, LocalDate fim);

    /** Sem "versioned": ler o feedback não pode dar 409 a quem está editando o texto. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Atualizacao a set a.feedbackVistoEm = :quando where a.id = :id and a.alunoId = :alunoId "
            + "and a.feedbackEm is not null and a.feedbackVistoEm is null")
    int marcarFeedbackVisto(UUID id, UUID alunoId, Instant quando);
}
