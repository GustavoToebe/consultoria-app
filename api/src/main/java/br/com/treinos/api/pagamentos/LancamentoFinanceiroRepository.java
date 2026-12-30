package br.com.treinos.api.pagamentos;

import br.com.treinos.api.web.Buscas;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}). */
public interface LancamentoFinanceiroRepository extends JpaRepository<LancamentoFinanceiro, UUID> {

    interface SomaMensal {
        Integer getAno();

        Integer getMes();

        TipoDeLancamento getTipo();

        Long getTotal();
    }

    /**
     * A lista filtrada (lote 2 dos filtros): período, tipo ({@code null} = os dois), categorias (comparadas em minúsculas;
     * {@code filtraCategorias} liga, e a coleção nunca vai vazia) e busca na descrição ({@code texto} é o padrão do LIKE).
     */
    @Query(value = "select l from LancamentoFinanceiro l where " + FILTRO
            + "order by l.data desc, l.criadoEm desc, l.id desc",
            countQuery = "select count(l) from LancamentoFinanceiro l where " + FILTRO)
    Page<LancamentoFinanceiro> filtrar(LocalDate de, LocalDate ate, TipoDeLancamento tipo, boolean filtraCategorias,
                                       Collection<String> categorias, boolean busca, String texto, Pageable pagina);

    String FILTRO = "l.data between :de and :ate and (:tipo is null or l.tipo = :tipo) "
            + "and (:filtraCategorias = false or lower(l.categoria) in :categorias) "
            + "and (:busca = false or " + Buscas.SQL_SEM_ACENTO_ANTES + "l.descricao" + Buscas.SQL_SEM_ACENTO_DEPOIS + " like :texto escape '\\') ";

    /**
     * O que de fato saiu ou entrou (regime de caixa): pago, ou linha sem situação (anterior a esta frente). Quem usa limita a
     * data a hoje, então a sem situação com data futura nunca entra.
     */
    String REALIZADO = "(l.situacao is null or l.situacao = br.com.treinos.api.pagamentos.SituacaoDeLancamento.PAGO)";

    Optional<LancamentoFinanceiro> findFirstByPedidoId(UUID pedidoId);

    long countByIdIn(Collection<UUID> ids);

    boolean existsBySerieIdAndSerieNumeroAndSituacao(UUID serieId, Integer serieNumero, SituacaoDeLancamento situacao);

    List<LancamentoFinanceiro> findBySerieIdAndSerieNumeroGreaterThanEqualAndSituacao(UUID serieId, Integer serieNumero,
                                                                                    SituacaoDeLancamento situacao);

    /** As saídas que faltam pagar (a sem situação com data futura também), da mais antiga à mais distante. */
    @Query("select l from LancamentoFinanceiro l where l.tipo = br.com.treinos.api.pagamentos.TipoDeLancamento.SAIDA "
            + "and (l.situacao = br.com.treinos.api.pagamentos.SituacaoDeLancamento.A_PAGAR "
            + "or (l.situacao is null and l.data > :hoje)) order by l.data, l.criadoEm, l.id")
    List<LancamentoFinanceiro> saidasAPagar(LocalDate hoje);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.contaId = :contaId, l.versao = l.versao + 1 "
            + "where l.consultoriaId = :consultoriaId and l.id in :ids and l.contaId is null and l.data <= :hoje and " + REALIZADO)
    int definirContaNosItens(UUID consultoriaId, UUID contaId, Collection<UUID> ids, LocalDate hoje);

    /** As linhas sem conta que já saíram ou entraram. */
    @Query("select count(l) from LancamentoFinanceiro l where l.contaId is null and l.data <= :hoje and " + REALIZADO)
    long realizadosSemConta(LocalDate hoje);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.contaId = :contaId, l.versao = l.versao + 1 "
            + "where l.consultoriaId = :consultoriaId and l.contaId is null and l.data between :de and :ate and " + REALIZADO)
    int definirContaNosSemConta(UUID consultoriaId, UUID contaId, LocalDate de, LocalDate ate);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.contaId = null, l.versao = l.versao + 1 where l.consultoriaId = :consultoriaId "
            + "and l.contaId = :contaId and l.situacao = br.com.treinos.api.pagamentos.SituacaoDeLancamento.A_PAGAR")
    void tirarContaDosAPagar(UUID consultoriaId, UUID contaId);

    // ---- conversão do que veio antes desta frente (RotinaDeLancamentos) ----

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.situacao = br.com.treinos.api.pagamentos.SituacaoDeLancamento.PAGO "
            + "where l.consultoriaId = :consultoriaId and l.situacao is null and l.data <= :hoje")
    int converterPagos(UUID consultoriaId, LocalDate hoje);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.situacao = br.com.treinos.api.pagamentos.SituacaoDeLancamento.A_PAGAR, "
            + "l.vencimento = l.data where l.consultoriaId = :consultoriaId and l.situacao is null and l.data > :hoje")
    int converterAPagar(UUID consultoriaId, LocalDate hoje);

    interface GrafiaSemCategoria {
        String getCategoria();

        TipoDeLancamento getTipo();
    }

    /** Os textos livres ainda sem categoria cadastrada, o mais usado primeiro (é a grafia que fica). */
    @Query("select l.categoria as categoria, l.tipo as tipo from LancamentoFinanceiro l "
            + "where l.categoriaId is null and l.categoria is not null group by l.categoria, l.tipo "
            + "order by count(l) desc, l.categoria, l.tipo")
    List<GrafiaSemCategoria> semCategoria();

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.categoriaId = :categoriaId, l.categoria = :nome "
            + "where l.consultoriaId = :consultoriaId and l.categoriaId is null and l.categoria = :grafia and l.tipo = :tipo")
    void ligarCategoria(UUID consultoriaId, String grafia, TipoDeLancamento tipo, UUID categoriaId, String nome);

    /** As categorias já usadas (para o filtro), em ordem alfabética; até 200. */
    @Query("select distinct l.categoria from LancamentoFinanceiro l where l.categoria is not null order by l.categoria")
    List<String> categorias(Pageable limite);

    List<LancamentoFinanceiro> findByDataBetweenOrderByDataAscCriadoEmAscIdAsc(LocalDate de, LocalDate ate);

    long countByDataBetween(LocalDate de, LocalDate ate);

    /** Só o realizado; quem chama passa em {@code ate} no máximo hoje. */
    @Query("select extract(year from l.data) as ano, extract(month from l.data) as mes, l.tipo as tipo, "
            + "sum(l.valorCentavos) as total from LancamentoFinanceiro l where l.data between :de and :ate and " + REALIZADO + " "
            + "group by extract(year from l.data), extract(month from l.data), l.tipo")
    List<SomaMensal> somaPorMes(LocalDate de, LocalDate ate);
}
