package br.com.treinos.api.satisfacao;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * JPQL derivada ou com {@code @TenantId}: sempre recortada pela consultoria da sessão. As contagens do painel recebem
 * {@code responsavelId} (a trava "só os próprios alunos"; nulo = todos).
 */
public interface SatisfacaoConviteRepository extends JpaRepository<SatisfacaoConvite, UUID> {

    Optional<SatisfacaoConvite> findFirstByAlunoIdOrderByCriadoEmDesc(UUID alunoId);

    /** Trava o convite que está sendo respondido (duplo clique ou duas abas). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from SatisfacaoConvite c where c.id = :id")
    Optional<SatisfacaoConvite> travar(UUID id);

    /** Quem já recebeu convite a partir de {@code desde} (qualquer situação): é a trava anti-spam de 30 dias. */
    @Query("select c.alunoId from SatisfacaoConvite c where c.criadoEm > :desde")
    Set<UUID> alunosConvidadosDesde(Instant desde);

    @Query("select count(c) from SatisfacaoConvite c where c.criadoEm >= :de and c.criadoEm < :ate"
            + " and (:responsavelId is null or exists (select 1 from Aluno a where a.id = c.alunoId and a.responsavelId = :responsavelId))")
    long convidadosNoPeriodo(Instant de, Instant ate, UUID responsavelId);

    @Query("select count(c) from SatisfacaoConvite c where c.criadoEm >= :de and c.criadoEm < :ate and c.respondidoEm is not null"
            + " and (:responsavelId is null or exists (select 1 from Aluno a where a.id = c.alunoId and a.responsavelId = :responsavelId))")
    long respondidosNoPeriodo(Instant de, Instant ate, UUID responsavelId);

    List<SatisfacaoConvite> findByAlunoId(UUID alunoId);
}
