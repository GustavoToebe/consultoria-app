package br.com.treinos.api.fotos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** O {@code @TenantId} vale nos métodos derivados; a consulta escrita filtra a consultoria. Ela nunca vem do cliente. */
interface SessaoMidiaRepository extends JpaRepository<SessaoMidia, UUID> {

    /** As mídias da sessão não apagadas (pendentes inclusive), na ordem de exibição. */
    List<SessaoMidia> findBySessaoConcluidaIdAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId);

    List<SessaoMidia> findBySessaoConcluidaIdAndSituacaoAndApagadaEmIsNullOrderByOrdemAscCriadoEmAsc(UUID sessaoConcluidaId, String situacao);

    List<SessaoMidia> findByAlunoId(UUID alunoId);

    /** Da consultoria atual (o tenant da sessão): as não apagadas que ficaram na {@code situacao} dada antes de {@code limite}. */
    List<SessaoMidia> findBySituacaoAndApagadaEmIsNullAndCriadoEmBefore(String situacao, Instant limite);

    /** Limite diário do aluno: as de hoje contam, pendentes, ok e apagadas. */
    long countByAlunoIdAndCriadoEmAfter(UUID alunoId, Instant desde);

    /** Apaga a linha só se ainda estiver pendente e não apagada; devolve quantas saíram (0 ou 1). */
    @Modifying
    @Query("delete from SessaoMidia m where m.id = :id and m.consultoriaId = :consultoriaId and m.situacao = 'PENDENTE' "
            + "and m.apagadaEm is null")
    int apagarSePendente(UUID consultoriaId, UUID id);
}
