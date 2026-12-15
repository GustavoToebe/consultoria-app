package br.com.treinos.api.satisfacao;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * JPQL com {@code @TenantId}: sempre recortada pela consultoria da sessão. As consultas da equipe recebem {@code responsavelId}
 * (a trava "só os próprios alunos"; nulo = todos).
 */
public interface SatisfacaoRespostaRepository extends JpaRepository<SatisfacaoResposta, UUID> {

    Optional<SatisfacaoResposta> findByConviteId(UUID conviteId);

    /** Anonimizar e excluir a conta: o texto livre e o aceite de contato saem; nota, datas e áreas ficam (agregados da consultoria). */
    @Modifying
    @Query("update SatisfacaoResposta r set r.motivo = null, r.relatoProblema = null, r.autorizaContato = false where r.alunoId = :alunoId")
    int limparTextoDoAluno(UUID alunoId);

    List<SatisfacaoResposta> findByAlunoIdOrderByCriadoEmDesc(UUID alunoId);

    @Query("select r.notaGeral from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate"
            + " and (:responsavelId is null or exists (select 1 from Aluno a where a.id = r.alunoId and a.responsavelId = :responsavelId))")
    List<Integer> notasNoPeriodo(Instant de, Instant ate, UUID responsavelId);

    @Query("select count(r) from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate and r.atencao = true"
            + " and (:responsavelId is null or exists (select 1 from Aluno a where a.id = r.alunoId and a.responsavelId = :responsavelId))")
    long comAtencaoNoPeriodo(Instant de, Instant ate, UUID responsavelId);

    @Query("select r from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate "
            + "and (:soAtencao = false or r.atencao = true) and (:soContato = false or r.autorizaContato = true) "
            + "and (:soProblema = false or r.teveProblema = true) and (:responsavelId is null or exists (select 1 from Aluno a where a.id = r.alunoId and a.responsavelId = :responsavelId)) order by r.criadoEm desc, r.id desc")
    Page<SatisfacaoResposta> listar(Instant de, Instant ate, boolean soAtencao, boolean soContato, boolean soProblema, UUID responsavelId,
                                    Pageable pagina);
}
