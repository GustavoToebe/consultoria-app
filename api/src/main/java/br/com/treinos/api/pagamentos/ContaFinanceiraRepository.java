package br.com.treinos.api.pagamentos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}). */
public interface ContaFinanceiraRepository extends JpaRepository<ContaFinanceira, UUID> {

    /** Trava compartilhada de quem vai gravar a conta num registro: quem exclui ou arquiva espera. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select k from ContaFinanceira k where k.id = :id")
    Optional<ContaFinanceira> travarParaUso(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select k from ContaFinanceira k where k.id = :id")
    Optional<ContaFinanceira> travarParaAlterar(UUID id);

    List<ContaFinanceira> findAllByOrderByNomeAscIdAsc();

    Optional<ContaFinanceira> findByPedidoId(UUID pedidoId);

    interface Movimento {
        UUID getContaId();

        Long getTotal();
    }

    /** Pagas que caíram em cada conta, da data inicial dela até hoje: líquido (ou bruto) menos a retenção da plataforma. */
    @Query("select c.contaId as contaId, "
            + "sum(coalesce(c.valorLiquidoCentavos, c.valorCentavos) - coalesce(c.retencaoCentavos, 0)) as total "
            + "from CobrancaAluno c, ContaFinanceira k where c.contaId = k.id and c.situacao = :paga "
            + "and c.pagoEm >= k.dataInicial and c.pagoEm <= :hoje group by c.contaId")
    List<Movimento> recebidoPorConta(CobrancaAluno.Situacao paga, LocalDate hoje);

    /** Entradas menos saídas realizadas de cada conta, da data inicial dela até hoje. */
    @Query("select l.contaId as contaId, sum(case when l.tipo = :entrada then l.valorCentavos else -l.valorCentavos end) as total "
            + "from LancamentoFinanceiro l, ContaFinanceira k where l.contaId = k.id and "
            + LancamentoFinanceiroRepository.REALIZADO + " and l.data >= k.dataInicial and l.data <= :hoje group by l.contaId")
    List<Movimento> lancadoPorConta(TipoDeLancamento entrada, LocalDate hoje);

    @Query("select t.destinoId as contaId, sum(t.valorCentavos) as total from TransferenciaFinanceira t, ContaFinanceira k "
            + "where t.destinoId = k.id and t.data >= k.dataInicial and t.data <= :hoje group by t.destinoId")
    List<Movimento> transferidoPara(LocalDate hoje);

    @Query("select t.origemId as contaId, sum(t.valorCentavos) as total from TransferenciaFinanceira t, ContaFinanceira k "
            + "where t.origemId = k.id and t.data >= k.dataInicial and t.data <= :hoje group by t.origemId")
    List<Movimento> transferidoDe(LocalDate hoje);

    /** As que aparecem em cobrança, lançamento, transferência ou numa repetição que continua: não podem ser excluídas. */
    @Query("select k.id from ContaFinanceira k where exists (select 1 from CobrancaAluno c where c.contaId = k.id) "
            + "or exists (select 1 from LancamentoFinanceiro l where l.contaId = k.id) "
            + "or exists (select 1 from TransferenciaFinanceira t where t.origemId = k.id or t.destinoId = k.id) "
            + "or exists (select 1 from SerieDeLancamento s where s.contaId = k.id and s.encerradaEm is null)")
    List<UUID> comMovimentacao();
}
