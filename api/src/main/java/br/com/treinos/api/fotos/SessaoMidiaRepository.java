package br.com.treinos.api.fotos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Métodos derivados: o {@code @TenantId} vale em todos (a consultoria nunca vem do cliente). */
interface SessaoMidiaRepository extends JpaRepository<SessaoMidia, UUID> {

    /** Todas as mídias da sessão (pendentes inclusive), na ordem de exibição. */
    List<SessaoMidia> findBySessaoConcluidaIdOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId);

    List<SessaoMidia> findBySessaoConcluidaIdAndSituacaoOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId, String situacao);

    List<SessaoMidia> findByAlunoId(UUID alunoId);

    /** Da consultoria atual (o tenant da sessão): as que ficaram na {@code situacao} dada antes de {@code limite}. */
    List<SessaoMidia> findBySituacaoAndCriadoEmBefore(String situacao, Instant limite);

    long countBySessaoConcluidaIdAndSituacao(UUID sessaoConcluidaId, String situacao);

    /** Limite diário do aluno: as de hoje contam, pendentes e ok (as removidas já não existem). */
    long countByAlunoIdAndCriadoEmAfter(UUID alunoId, Instant desde);
}
