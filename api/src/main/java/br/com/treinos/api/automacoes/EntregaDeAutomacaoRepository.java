package br.com.treinos.api.automacoes;

import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). {@code responsavel} é a trava "só os próprios alunos" (nulo = todos). */
public interface EntregaDeAutomacaoRepository extends JpaRepository<EntregaDeAutomacao, UUID> {

    /** Para revisar: o aviso privado ainda não resolvido e a conversa com resposta do aluno ainda não vista. */
    @Query("select e from EntregaDeAutomacao e, Aluno a where a.id = e.alunoId and (:responsavel is null or a.responsavelId = :responsavel) "
            + "and (e.situacao = br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao.PENDENTE or e.aguardaEquipe = true) "
            + "order by e.criadaEm desc, e.id")
    Page<EntregaDeAutomacao> paraRevisar(UUID responsavel, Pageable pagina);

    /** {@code soRespostas}: só as conversas em que o aluno escreveu (a pergunta semanal respondida). */
    @Query("select e from EntregaDeAutomacao e, Aluno a where a.id = e.alunoId and (:responsavel is null or a.responsavelId = :responsavel) "
            + "and e.situacao in :situacoes and (:soRespostas = false or exists (select 1 from RespostaDeAutomacao r "
            + "where r.entregaId = e.id and r.doAluno = true)) order by e.criadaEm desc, e.id")
    Page<EntregaDeAutomacao> historico(UUID responsavel, Collection<Situacao> situacoes, boolean soRespostas, Pageable pagina);

    /** O que já foi gerado para estas ocorrências (a prévia dos próximos destinatários). */
    List<EntregaDeAutomacao> findByRegraIdAndOcorrenciaIn(UUID regraId, Collection<String> ocorrencias);

    /** Para alterar: trava a linha, para dois cliques (ou dois membros) não enviarem duas vezes. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from EntregaDeAutomacao e where e.id = :id")
    Optional<EntregaDeAutomacao> travar(UUID id);

    List<EntregaDeAutomacao> findByRegraIdAndSituacao(UUID regraId, Situacao situacao);

    boolean existsByRegraIdAndSituacao(UUID regraId, Situacao situacao);

    /** As mensagens do aluno: só o que foi enviado a ele. */
    List<EntregaDeAutomacao> findTop50ByAlunoIdAndSituacaoOrderByEnviadaEmDescIdDesc(UUID alunoId, Situacao situacao);

    List<EntregaDeAutomacao> findByAlunoIdAndSituacaoNotOrderByCriadaEmAscIdAsc(UUID alunoId, Situacao situacao);
}
