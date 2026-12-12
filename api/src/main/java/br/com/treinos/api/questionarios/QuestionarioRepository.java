package br.com.treinos.api.questionarios;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionarioRepository extends JpaRepository<Questionario, UUID> {
    Optional<Questionario> findByPadraoTrueAndFinalidade(Finalidade finalidade);

    Optional<Questionario> findByCodigoPublico(String codigoPublico);

    /**
     * Trava a linha do link pelo código (o envio público conta o teto diário com ela travada: dois envios simultâneos no
     * último lugar ficam em série). Quem chama confere {@link Questionario#isLinkPublicoAberto()}.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from Questionario q where q.codigoPublico = :codigo")
    Optional<Questionario> buscarPorCodigoParaTrava(String codigo);

    /** Trava a linha: publicar e trocar o padrão em paralelo esperam em fila e a segunda cai em CONFLITO_EDICAO. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from Questionario q where q.id = :id")
    Optional<Questionario> buscarParaAlterar(UUID id);

    boolean existsByNomeIgnoreCaseAndArquivadoFalse(String nome);

    boolean existsByNomeIgnoreCaseAndArquivadoFalseAndIdNot(String nome, UUID id);

    List<Questionario> findByArquivadoAndFinalidadeOrderByNomeAsc(boolean arquivado, Finalidade finalidade);

    /** Ativos e arquivados juntos ({@code arquivados=todos} na lista). */
    List<Questionario> findByFinalidadeOrderByNomeAsc(Finalidade finalidade);

    /** Contagens para a lista (uma consulta por tipo de uso, sem N+1). Todas passam pelo @TenantId. */
    @Query("select new br.com.treinos.api.questionarios.ContagemPorQuestionario(a.questionarioId, count(a)) "
            + "from Aluno a where a.questionarioId is not null group by a.questionarioId")
    List<ContagemPorQuestionario> contarAlunos();

    /** "Usado em N pastas": pastas com algum item vivo de atualização que usa o questionário. */
    @Query("select new br.com.treinos.api.questionarios.ContagemPorQuestionario(i.questionarioId, count(distinct i.pastaId)) "
            + "from br.com.treinos.api.atualizacoes.AtualizacaoItem i where i.questionarioId is not null and i.pastaId is not null "
            + "and i.removidoEm is null group by i.questionarioId")
    List<ContagemPorQuestionario> contarPastas();

    @Query("select new br.com.treinos.api.questionarios.ContagemPorQuestionario(v.questionarioId, count(t)) "
            + "from Atualizacao t, QuestionarioVersao v where t.questionarioVersaoId = v.id group by v.questionarioId")
    List<ContagemPorQuestionario> contarEnvios();

    /** Anamneses atribuídas por questionário (contam como envios: a versão fica presa à atribuição). */
    @Query("select new br.com.treinos.api.questionarios.ContagemPorQuestionario(v.questionarioId, count(n)) "
            + "from Anamnese n, QuestionarioVersao v where n.questionarioVersaoId = v.id group by v.questionarioId")
    List<ContagemPorQuestionario> contarAnamneses();

    /** Inscrições recebidas por questionário (contam como envios: a inscrição guarda a versão respondida). */
    @Query("select new br.com.treinos.api.questionarios.ContagemPorQuestionario(v.questionarioId, count(i)) "
            + "from Inscricao i, QuestionarioVersao v where i.questionarioVersaoId = v.id group by v.questionarioId")
    List<ContagemPorQuestionario> contarInscricoes();

    /** Quantas inscrições (em qualquer situação) responderam alguma versão deste questionário (impede excluir). */
    @Query("select count(i) from Inscricao i, QuestionarioVersao v "
            + "where i.questionarioVersaoId = v.id and v.questionarioId = :id")
    long contarInscricoesDo(UUID id);

    /** Quantos envios apontam para alguma versão deste questionário (impede excluir). */
    @Query("select count(t) from Atualizacao t, QuestionarioVersao v "
            + "where t.questionarioVersaoId = v.id and v.questionarioId = :id")
    long contarEnviosDo(UUID id);

    /** Quantas anamneses (em qualquer situação) usam alguma versão deste questionário (impede excluir). */
    @Query("select count(n) from Anamnese n, QuestionarioVersao v "
            + "where n.questionarioVersaoId = v.id and v.questionarioId = :id")
    long contarAnamnesesDo(UUID id);

    /** Rascunhos de todos os questionários da consultoria: as imagens que eles citam não são órfãs. */
    @Query("select q.rascunho from Questionario q")
    List<String> rascunhos();
}
