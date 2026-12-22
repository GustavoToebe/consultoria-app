package br.com.treinos.api.pagamentos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}). */
public interface CobrancaPreAceiteRepository extends JpaRepository<CobrancaPreAceite, UUID> {

    /** Só o id da inscrição, para travá-la antes: a entidade entra na sessão já travada. */
    @Query("select c.inscricaoId from CobrancaPreAceite c where c.id = :id and c.provedor = :provedor")
    Optional<UUID> inscricaoDe(UUID id, String provedor);

    @Query("select c.slug from CobrancaPreAceite c where c.id = :id")
    Optional<String> slugDe(UUID id);

    /** A cobrança do aluno que nasceu deste link (nula até o aceite). */
    @Query("select c.cobrancaAlunoId from CobrancaPreAceite c where c.id = :id")
    Optional<UUID> cobrancaDoAluno(UUID id);

    /** Chamar com a inscrição já travada. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaPreAceite c where c.id = :id")
    Optional<CobrancaPreAceite> buscarParaAlterar(UUID id);

    /** A aberta ou a paga da inscrição (no máximo uma de cada, V270). Chamar com a inscrição já travada. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaPreAceite c where c.inscricaoId = :inscricaoId and c.situacao = :situacao")
    Optional<CobrancaPreAceite> daInscricaoParaAlterar(UUID inscricaoId, CobrancaPreAceite.Situacao situacao);

    Optional<CobrancaPreAceite> findFirstByInscricaoIdOrderByCriadaEmDescIdDesc(UUID inscricaoId);

    Optional<CobrancaPreAceite> findByIdAndTransacaoAndSituacao(UUID id, String transacao, CobrancaPreAceite.Situacao situacao);

    boolean existsByProvedorAndTransacao(String provedor, String transacao);

    boolean existsByProvedorAndSituacao(String provedor, CobrancaPreAceite.Situacao situacao);

    /** Quantos links o provedor ainda aceita: abertos e não vencidos. */
    @Query("select count(c) from CobrancaPreAceite c where c.provedor = :provedor "
            + "and c.situacao = br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao.ABERTA "
            + "and (c.validoAte is null or c.validoAte > :agora)")
    long contarPagaveis(String provedor, Instant agora);

    /**
     * Trocou ou removeu a credencial da InfinitePay: os links abertos levam a conta antiga e deixam de valer.
     * A linha travada pela conclusão de
     * um pagamento é esperada e conferida de novo (só muda o que segue aberto).
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaPreAceite c set c.situacao = br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao.CANCELADA, "
            + "c.atualizadaEm = :agora, c.versao = c.versao + 1 "
            + "where c.situacao = br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao.ABERTA and c.provedor = :provedor")
    int cancelarAbertasDo(String provedor, Instant agora);
}
