package br.com.treinos.api.fotos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Métodos derivados: o {@code @TenantId} vale em todos (a consultoria nunca vem do cliente). */
interface SessaoMidiaRepository extends JpaRepository<SessaoMidia, UUID> {

    /** As mídias da sessão não apagadas (pendentes inclusive), na ordem de exibição. */
    List<SessaoMidia> findBySessaoConcluidaIdAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId);

    List<SessaoMidia> findBySessaoConcluidaIdAndSituacaoAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId, String situacao);

    List<SessaoMidia> findByAlunoId(UUID alunoId);

    /** Da consultoria atual (o tenant da sessão): as não apagadas que ficaram na {@code situacao} dada antes de {@code limite}. */
    List<SessaoMidia> findBySituacaoAndApagadaEmIsNullAndCriadoEmBefore(String situacao, Instant limite);

    /** Limite diário do aluno: as de hoje contam, pendentes e ok; as apagadas não. */
    long countByAlunoIdAndApagadaEmIsNullAndCriadoEmAfter(UUID alunoId, Instant desde);
}
