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

/** JPQL com {@code @TenantId}: sempre recortada pela consultoria da sessão. */
public interface SatisfacaoRespostaRepository extends JpaRepository<SatisfacaoResposta, UUID> {

    Optional<SatisfacaoResposta> findByConviteId(UUID conviteId);

    /** Anonimizar e excluir a conta: o texto livre e o aceite de contato saem; nota, datas e áreas ficam (agregados da consultoria). */
    @Modifying
    @Query("update SatisfacaoResposta r set r.motivo = null, r.relatoProblema = null, r.autorizaContato = false where r.alunoId = :alunoId")
    int limparTextoDoAluno(UUID alunoId);

    List<SatisfacaoResposta> findByAlunoIdOrderByCriadoEmDesc(UUID alunoId);

    @Query("select r.notaGeral from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate")
    List<Integer> notasNoPeriodo(Instant de, Instant ate);

    @Query("select count(r) from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate and r.atencao = true")
    long comAtencaoNoPeriodo(Instant de, Instant ate);

    @Query("select r from SatisfacaoResposta r where r.criadoEm >= :de and r.criadoEm < :ate "
            + "and (:soAtencao = false or r.atencao = true) and (:soContato = false or r.autorizaContato = true) "
            + "and (:soProblema = false or r.teveProblema = true) order by r.criadoEm desc, r.id desc")
    Page<SatisfacaoResposta> listar(Instant de, Instant ate, boolean soAtencao, boolean soContato, boolean soProblema, Pageable pagina);
}
