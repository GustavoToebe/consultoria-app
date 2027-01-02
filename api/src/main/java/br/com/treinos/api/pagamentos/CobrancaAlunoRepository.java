package br.com.treinos.api.pagamentos;

import br.com.treinos.api.web.Buscas;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}, também nos {@code join ... on}). Os agregados
 * do painel recebem a situação como parâmetro (a comparação do enum com texto não passa no HQL) e o responsável do filtro
 * "Meus" ({@code null} = todos). Somas sem linha voltam {@code null}: "sem dado", nunca zero inventado.
 */
public interface CobrancaAlunoRepository extends JpaRepository<CobrancaAluno, UUID> {

    /** A contratação e o aluno de uma cobrança, lidos antes de travar (a cobrança só entra na sessão já travada). */
    interface Referencias {
        UUID getContratacaoId();

        UUID getAlunoId();
    }

    interface Soma {
        Long getTotal();

        Long getQuantidade();
    }

    interface TotaisDaLista {
        Long getTotal();

        Long getPago();

        Long getEmAberto();

        Long getVencido();

        /** Alunos distintos com cobrança ABERTA vencida (antes de hoje) no filtro: o cartão "Inadimplentes" da lista. */
        Long getAlunosInadimplentes();
    }

    /** Quantas cobranças há em cada segmento do topo da lista ({@link #CONTAGENS_POR_SEGMENTO}). */
    interface ContagensPorSegmento {
        /** ABERTA, vencida ou não. */
        Long getAbertas();

        /** ABERTA com vencimento antes de hoje. */
        Long getVencidas();

        Long getPagas();

        /** Todas as situações, canceladas incluídas. */
        Long getTodas();
    }

    interface SomaMensal {
        Integer getAno();

        Integer getMes();

        Long getTotal();
    }

    interface PorForma {
        FormaDePagamento getForma();

        Long getQuantidade();

        Long getTotal();
    }

    interface PorPlano {
        UUID getPlanoId();

        String getNome();

        Long getQuantidade();

        Long getTotal();
    }

    String LINHA = "select new br.com.treinos.api.pagamentos.LinhaDeCobranca(c, a.nome, p.nome, u.nome, original.situacao) "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join ContratacaoAluno k on k.id = c.contratacaoId "
            + "left join PlanoComercial p on p.id = k.planoComercialId "
            + "left join Usuario u on u.id = c.baixaPor "
            + "left join CobrancaAluno original on original.id = c.parcialDeId ";

    /** Só do formato antigo de {@code GET /financeiro/inadimplentes} (app já instalado). */
    String FILTRO = "where (:todas = true or c.situacao = :situacao) and (:soVencidas = false or c.vencimento < :hoje) "
            + "and c.vencimento between :de and :ate and (:alunoId is null or c.alunoId = :alunoId) "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) ";

    String CONTAGEM = "select count(c) from CobrancaAluno c join Aluno a on a.id = c.alunoId ";

    /**
     * Filtros da lista {@code GET /financeiro/cobrancas} (lote 2 dos filtros). Situações: sem nenhuma, todas; as gravadas
     * vêm em {@code situacoes} ({@code filtraSituacoes}), VENCIDA (aberta com vencimento antes de hoje, calculada) em
     * {@code soVencidas} e A_VENCER (aberta com vencimento de hoje em diante, calculada) em {@code soAVencer}, todas em OU.
     * {@code forma}: vazio = qualquer; {@code MANUAL} = baixa registrada pelo treinador
     * (provedor {@code MANUAL}); {@code ONLINE} = baixa confirmada por um provedor (as duas só em cobranças com baixa).
     * {@code nome} é o padrão do LIKE no nome do aluno ({@code busca} liga).
     */
    String FILTRO_DA_LISTA = "where ((:filtraSituacoes = false and :soVencidas = false and :soAVencer = false) "
            + "or (:filtraSituacoes = true and c.situacao in :situacoes) "
            + "or (:soVencidas = true and c.situacao = :aberta and c.vencimento < :hoje) "
            + "or (:soAVencer = true and c.situacao = :aberta and c.vencimento >= :hoje)) "
            + "and c.vencimento between :de and :ate and (:alunoId is null or c.alunoId = :alunoId) "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) "
            + "and (:planoId is null or k.planoComercialId = :planoId) "
            + "and (:forma = '' or (c.forma is not null and ((:forma = 'MANUAL' and c.provedor = 'MANUAL') "
            + "or (:forma = 'ONLINE' and c.provedor <> 'MANUAL')))) "
            + "and (:busca = false or " + Buscas.SQL_SEM_ACENTO_ANTES + "a.nome" + Buscas.SQL_SEM_ACENTO_DEPOIS + " like :nome escape '\\') "
            + "and c.criadoEm >= :emissaoDe and c.criadoEm < :emissaoAte "
            + "and (:filtraPagamento = false or c.pagoEm between :pagoDe and :pagoAte) ";

    // left join: a cobrança avulsa não tem contratação e tem de aparecer na lista, na contagem e nos totais.
    String CONTAGEM_DA_LISTA = "select count(c) from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join ContratacaoAluno k on k.id = c.contratacaoId ";

    /**
     * Totais da lista sobre o filtro inteiro ({@link #FILTRO_DA_LISTA}, sem paginar): CANCELADA e ESTORNADA ficam fora de tudo.
     * {@code total} = todas as demais (aberta, paga e contestada); {@code pago} = só PAGA (como o recebido do painel);
     * {@code emAberto} = ABERTA (inclui a vencida); {@code vencido} = ABERTA com vencimento antes de hoje;
     * {@code alunosInadimplentes} = alunos distintos com alguma ABERTA vencida (o {@code count} ignora o nulo do {@code case}).
     */
    String TOTAIS = "select coalesce(sum(c.valorCentavos), 0L) as total, "
            + "coalesce(sum(case when c.situacao = :paga then c.valorCentavos else 0L end), 0L) as pago, "
            + "coalesce(sum(case when c.situacao = :aberta then c.valorCentavos else 0L end), 0L) as emAberto, "
            + "coalesce(sum(case when c.situacao = :aberta and c.vencimento < :hoje then c.valorCentavos else 0L end), 0L) as vencido, "
            + "count(distinct case when c.situacao = :aberta and c.vencimento < :hoje then c.alunoId else null end) as alunosInadimplentes "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join ContratacaoAluno k on k.id = c.contratacaoId ";

    /** As contagens dos segmentos (A receber, Inadimplentes, Pagas, Todas): quem chama usa o filtro da lista sem nenhuma situação. */
    String CONTAGENS_POR_SEGMENTO = "select count(case when c.situacao = :aberta then c.id else null end) as abertas, "
            + "count(case when c.situacao = :aberta and c.vencimento < :hoje then c.id else null end) as vencidas, "
            + "count(case when c.situacao = :paga then c.id else null end) as pagas, count(c.id) as todas "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join ContratacaoAluno k on k.id = c.contratacaoId ";

    /** Quantas cobranças em cada mês de vencimento: quem chama usa o filtro da lista com o período de vencimento aberto. */
    String CONTAGEM_POR_MES = "select extract(year from c.vencimento) as ano, extract(month from c.vencimento) as mes, "
            + "count(c.id) as quantidade from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "left join ContratacaoAluno k on k.id = c.contratacaoId ";

    @Query("select c.contratacaoId as contratacaoId, c.alunoId as alunoId from CobrancaAluno c where c.id = :id")
    Optional<Referencias> referenciasDe(UUID id);

    /**
     * Só ids, ordenados da competência mais antiga para a mais nova ({@code pagina} de 1 item = a mais antiga): a conciliação da
     * Kiwify escolhe a mensalidade aberta a baixar e só depois a trava (a entidade entra na sessão já travada).
     */
    @Query("select c.id from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo = :tipo "
            + "and c.situacao = :situacao order by c.competencia asc, c.id asc")
    List<UUID> idsDaContratacao(UUID contratacaoId, CobrancaAluno.Tipo tipo, CobrancaAluno.Situacao situacao,
                                org.springframework.data.domain.Pageable pagina);

    /** A cobrança que já foi baixada por esta venda do provedor ({@code id_externo} é único por consultoria e provedor). */
    @Query("select c.id from CobrancaAluno c where c.provedor = :provedor and c.idExterno = :idExterno")
    Optional<UUID> idDaBaixaDoProvedor(String provedor, String idExterno);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.id = :id")
    Optional<CobrancaAluno> buscarParaAlterar(UUID id);

    /**
     * Maior competência de todas as MENSALIDADES da contratação, canceladas incluídas. A cobrança de saída tem a data do
     * encerramento como competência e nunca entra na conta do calendário.
     */
    @Query("select max(c.competencia) from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo = :mensalidade")
    Optional<LocalDate> maiorCompetenciaDaMensalidade(UUID contratacaoId, CobrancaAluno.Tipo mensalidade);

    default Optional<LocalDate> maiorCompetencia(UUID contratacaoId) {
        return maiorCompetenciaDaMensalidade(contratacaoId, CobrancaAluno.Tipo.MENSALIDADE);
    }

    /**
     * Maior competência da mensalidade fora das situações dadas (sem as que não cobrem período, dá o fim do último período em uso).
     * A que já recebeu parte entra sempre ({@link CobrancaAluno#cobrePeriodo()}).
     */
    @Query("select max(c.competencia) from CobrancaAluno c where c.contratacaoId = :contratacaoId "
            + "and c.tipo = :mensalidade and (c.situacao not in :excluidas or c.recebidoEmParteCentavos is not null)")
    Optional<LocalDate> maiorCompetenciaCobertaDaMensalidade(UUID contratacaoId, CobrancaAluno.Tipo mensalidade,
            Collection<CobrancaAluno.Situacao> excluidas);

    default Optional<LocalDate> maiorCompetenciaCoberta(UUID contratacaoId,
            Collection<CobrancaAluno.Situacao> excluidas) {
        return maiorCompetenciaCobertaDaMensalidade(contratacaoId, CobrancaAluno.Tipo.MENSALIDADE, excluidas);
    }

    /**
     * As mensalidades da contratação fora das situações dadas (a que já recebeu parte entra sempre), em ordem fixa (vencimento, id). A versão com trava é a do
     * encerrar: todas numa consulta só, na ordem que evita deadlock entre duas operações sobre a mesma contratação.
     */
    @Query("select c from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo = :mensalidade "
            + "and (c.situacao not in :excluidas or c.recebidoEmParteCentavos is not null) order by c.vencimento asc, c.id asc")
    List<CobrancaAluno> mensalidadesDaContratacao(UUID contratacaoId, CobrancaAluno.Tipo mensalidade,
            Collection<CobrancaAluno.Situacao> excluidas);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo = :mensalidade "
            + "and (c.situacao not in :excluidas or c.recebidoEmParteCentavos is not null) order by c.vencimento asc, c.id asc")
    List<CobrancaAluno> mensalidadesDaContratacaoTravadas(UUID contratacaoId, CobrancaAluno.Tipo mensalidade,
            Collection<CobrancaAluno.Situacao> excluidas);

    /**
     * Esquece o link das cobranças abertas da consultoria (a pagas, canceladas e as demais guardam o histórico). Serve para
     * quando a conta do recebimento online muda ou some: o link velho aponta para a conta antiga ou foi gerado com outra
     * regra (com ou sem chave). Update em lote, sem {@code versioned}: o link é metadado do provedor e não edição do
     * treinador (como {@code registrarLink}), então a versão da cobrança não sobe. O {@code @TenantId} filtra a consultoria.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaAluno c set c.linkUrl = null, c.linkSlug = null, c.linkValorCentavos = null, "
            + "c.linkGeradoEm = null, c.linkValidoAte = null where c.situacao = :aberta")
    int esquecerLinksDasAbertas(CobrancaAluno.Situacao aberta);

    /** As que ainda têm cobrança no Asaas: antes de remover a subconta, cada uma vai para a fila de cancelamento. */
    @Query("select c from CobrancaAluno c where c.situacao = :aberta and c.asaasCobrancaId is not null")
    List<CobrancaAluno> abertasComCobrancaAsaas(CobrancaAluno.Situacao aberta);

    /**
     * Compare-and-set do checkout do Asaas: grava o id da cobrança criada lá só se a linha ainda está ABERTA, com o valor usado
     * e sem id. Devolve 0 se outra aba ou um reajuste chegou antes. Sem {@code versioned}: o id é metadado do provedor.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaAluno c set c.asaasCobrancaId = :novo, c.retencaoCentavos = :retencao where c.id = :id "
            + "and c.situacao = :aberta and c.valorCentavos = :valor and c.asaasCobrancaId is null")
    int registrarPrimeiraCobrancaAsaas(UUID id, long valor, String novo, long retencao, CobrancaAluno.Situacao aberta);

    /** Igual ao anterior, trocando o id que o checkout viu ({@code anterior}) pelo novo. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaAluno c set c.asaasCobrancaId = :novo, c.retencaoCentavos = :retencao where c.id = :id "
            + "and c.situacao = :aberta and c.valorCentavos = :valor and c.asaasCobrancaId = :anterior")
    int trocarCobrancaAsaas(UUID id, long valor, String anterior, String novo, long retencao, CobrancaAluno.Situacao aberta);

    boolean existsByContratacaoIdAndCompetenciaAndTipo(UUID contratacaoId, LocalDate competencia, CobrancaAluno.Tipo tipo);

    boolean existsByContratacaoIdAndCompetenciaAndTipoAndSituacao(UUID contratacaoId, LocalDate competencia,
            CobrancaAluno.Tipo tipo, CobrancaAluno.Situacao situacao);

    default boolean existsMensalidade(UUID contratacaoId, LocalDate competencia) {
        return existsByContratacaoIdAndCompetenciaAndTipo(contratacaoId, competencia, CobrancaAluno.Tipo.MENSALIDADE);
    }

    default boolean existsMensalidadeNaSituacao(UUID contratacaoId, LocalDate competencia, CobrancaAluno.Situacao situacao) {
        return existsByContratacaoIdAndCompetenciaAndTipoAndSituacao(contratacaoId, competencia,
                CobrancaAluno.Tipo.MENSALIDADE, situacao);
    }

    /** Todas as mensalidades (ou outro tipo) da contratação, em qualquer situação (troca de plano). */
    List<CobrancaAluno> findByContratacaoIdAndTipo(UUID contratacaoId, CobrancaAluno.Tipo tipo);

    /** Para reajustar: travadas, para a escrita da entidade não passar por cima do id que o checkout gravou. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo = :tipo "
            + "and c.situacao = :situacao and c.vencimento >= :vencimento order by c.vencimento asc, c.id asc")
    List<CobrancaAluno> aVencerTravadas(UUID contratacaoId, CobrancaAluno.Tipo tipo, CobrancaAluno.Situacao situacao,
            LocalDate vencimento);

    /** Para cancelar na saída do aluno: travadas pelo mesmo motivo de {@link #aVencerTravadas}. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.alunoId = :alunoId and c.situacao = :situacao order by c.id")
    List<CobrancaAluno> doAlunoTravadas(UUID alunoId, CobrancaAluno.Situacao situacao);

    List<CobrancaAluno> findByAlunoIdAndSituacao(UUID alunoId, CobrancaAluno.Situacao situacao);

    boolean existsByAlunoIdAndSituacaoAndVencimentoBefore(UUID alunoId, CobrancaAluno.Situacao situacao, LocalDate hoje);

    List<CobrancaAluno> findByAlunoId(UUID alunoId);

    /** As da situação com vencimento no período; com responsável, só as dos alunos dele. */
    @Query("select c from CobrancaAluno c join Aluno a on a.id = c.alunoId where c.situacao = :situacao "
            + "and c.vencimento between :de and :ate and (:responsavelId is null or a.responsavelId = :responsavelId)")
    List<CobrancaAluno> doPeriodo(CobrancaAluno.Situacao situacao, LocalDate de, LocalDate ate, UUID responsavelId);

    List<CobrancaAluno> findByAlunoIdAndSituacaoOrderByVencimentoAscIdAsc(UUID alunoId, CobrancaAluno.Situacao situacao);

    /** As 24 mais recentes (a avulsa, sem competência, entra pelo vencimento). */
    @Query("select c from CobrancaAluno c where c.alunoId = :alunoId and c.situacao in :situacoes "
            + "order by coalesce(c.competencia, c.vencimento) desc, c.id desc limit 24")
    List<CobrancaAluno> findTop24ByAlunoIdAndSituacaoInOrderByCompetenciaDescIdDesc(UUID alunoId,
            Collection<CobrancaAluno.Situacao> situacoes);

    long countByVencimentoBetween(LocalDate de, LocalDate ate);

    long countByProvedorAndSituacao(String provedor, CobrancaAluno.Situacao situacao);

    /** O aluno de cada cobrança pedida (sem travar): o que sobra do pedido é de outra consultoria ou não existe (o {@code @TenantId} filtra). */
    interface Dono {
        UUID getId();

        UUID getAlunoId();
    }

    @Query("select c.id as id, c.alunoId as alunoId from CobrancaAluno c where c.id in :ids")
    List<Dono> donosDe(Collection<UUID> ids);

    /** As originais de uma renegociação, travadas numa consulta só e em ordem fixa de id (a trava do aluno já foi tomada antes). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.id in :ids order by c.id")
    List<CobrancaAluno> travarPorIds(Collection<UUID> ids);

    /** As cobranças de um acordo (originais RENEGOCIADA e parcelas), travadas em ordem fixa de id. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.acordoId = :acordoId order by c.id")
    List<CobrancaAluno> travarDoAcordo(UUID acordoId);

    /** As cobranças do contrato fechado (entrada, parcelas, saldo), em ordem fixa; a multa de saída não entra (V098). */
    @Query("select c from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo in :tipos "
            + "order by c.vencimento asc, c.id asc")
    List<CobrancaAluno> doContrato(UUID contratacaoId, Collection<CobrancaAluno.Tipo> tipos);

    /** As mesmas, travadas numa consulta só e em ordem fixa (depois da trava do aluno e da contratação, como em {@link Travas}). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CobrancaAluno c where c.contratacaoId = :contratacaoId and c.tipo in :tipos "
            + "order by c.vencimento asc, c.id asc")
    List<CobrancaAluno> doContratoTravadas(UUID contratacaoId, Collection<CobrancaAluno.Tipo> tipos);

    default List<CobrancaAluno> doContrato(UUID contratacaoId) {
        return doContrato(contratacaoId, CobrancaAluno.DO_CONTRATO);
    }

    default List<CobrancaAluno> doContratoTravadas(UUID contratacaoId) {
        return doContratoTravadas(contratacaoId, CobrancaAluno.DO_CONTRATO);
    }

    /** O bloco {@code contrato} da resposta; nulo no recorrente (nada é lido). */
    default PagamentosDtos.ContratoDaContratacao contratoDe(ContratacaoAluno c, LocalDate hoje) {
        if (!c.fechado()) {
            return null;
        }
        return ContaDoContrato.bloco(c.getModoCobranca(), c.getValorTotalCentavos(),
                doContrato(c.getId()).stream().map(ContaDoContrato.Linha::de).toList(), hoje);
    }

    /** A cobrança que já nasceu deste pedido do pagamento do saldo (o {@code @TenantId} filtra a consultoria). */
    Optional<CobrancaAluno> findFirstByPedidoId(UUID pedidoId);

    /**
     * Os alunos com ao menos uma cobrança ABERTA vencida (antes de {@code hoje}); o mesmo escopo "meus" dos inadimplentes
     * ({@code responsavelId} nulo = todos). Em ordem de id, limitada pela página, para o teto ser fixo. Só para o app já instalado
     * ({@code GET /financeiro/alunos-em-atraso}).
     */
    @Query("select distinct c.alunoId from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :aberta and c.vencimento < :hoje "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) order by c.alunoId")
    List<UUID> alunosEmAtraso(CobrancaAluno.Situacao aberta, LocalDate hoje, UUID responsavelId, Pageable pagina);

    // ---- Vencidas: ABERTA com vencimento antes de hoje (Brasília), sem recorte de período ----

    /** O filtro único das vencidas (o painel e os inadimplentes leem por aqui); "meus" = alunos do responsável. */
    String VENCIDAS = "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :aberta and c.vencimento < :hoje "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) ";

    String VENCIDAS_POR_ALUNO = "select c.alunoId as alunoId, a.nome as alunoNome, sum(c.valorCentavos) as total, "
            + "count(c) as cobrancas, min(c.vencimento) as maisAntiga " + VENCIDAS + "group by c.alunoId, a.nome ";

    interface ResumoDasVencidas {
        Long getTotal();

        Long getCobrancas();

        Long getAlunos();
    }

    interface VencidasDoAluno {
        UUID getAlunoId();

        String getAlunoNome();

        Long getTotal();

        Long getCobrancas();

        LocalDate getMaisAntiga();
    }

    interface CobrancaDoAluno {
        UUID getAlunoId();

        UUID getId();
    }

    interface UltimoLembrete {
        UUID getCobrancaId();

        Instant getEnviadoEm();
    }

    /** Soma, cobranças e alunos distintos das vencidas; soma sem linha volta nula (o serviço a lê como 0). */
    @Query("select sum(c.valorCentavos) as total, count(c) as cobrancas, count(distinct c.alunoId) as alunos " + VENCIDAS)
    ResumoDasVencidas resumoDasVencidas(CobrancaAluno.Situacao aberta, LocalDate hoje, UUID responsavelId);

    /** Uma linha por aluno: maior atraso primeiro, depois maior valor, nome e id (id deixa a paginação estável). */
    @Query(VENCIDAS_POR_ALUNO + "order by min(c.vencimento) asc, sum(c.valorCentavos) desc, a.nome asc, c.alunoId asc")
    List<VencidasDoAluno> vencidasPorAlunoPorDias(CobrancaAluno.Situacao aberta, LocalDate hoje, UUID responsavelId,
            Pageable pagina);

    /** Uma linha por aluno: maior valor primeiro, depois maior atraso, nome e id. */
    @Query(VENCIDAS_POR_ALUNO + "order by sum(c.valorCentavos) desc, min(c.vencimento) asc, a.nome asc, c.alunoId asc")
    List<VencidasDoAluno> vencidasPorAlunoPorValor(CobrancaAluno.Situacao aberta, LocalDate hoje, UUID responsavelId,
            Pageable pagina);

    /** As vencidas dos alunos dados, da mais antiga (vencimento, id): a primeira de cada aluno é a "mais antiga". */
    @Query("select c.alunoId as alunoId, c.id as id from CobrancaAluno c where c.situacao = :aberta "
            + "and c.vencimento < :hoje and c.alunoId in :alunoIds order by c.alunoId, c.vencimento asc, c.id asc")
    List<CobrancaDoAluno> vencidasDosAlunos(CobrancaAluno.Situacao aberta, LocalDate hoje, Collection<UUID> alunoIds);

    /** O maior {@code enviado_em} dos lembretes na situação dada, por cobrança (só o instante; o {@code @TenantId} filtra). */
    @Query("select l.cobrancaId as cobrancaId, max(l.enviadoEm) as enviadoEm from LembreteDeCobranca l "
            + "where l.cobrancaId in :cobrancaIds and l.situacao = :enviado group by l.cobrancaId")
    List<UltimoLembrete> ultimosLembretes(Collection<UUID> cobrancaIds, LembreteDeCobranca.Situacao enviado);

    /** O que um pedido da avulsa já gerou nesta consultoria (o {@code @TenantId} filtra): cobranças e alunos distintos. */
    interface DoPedido {
        Long getCobrancas();

        Long getAlunos();
    }

    @Query("select count(c) as cobrancas, count(distinct c.alunoId) as alunos from CobrancaAluno c where c.pedidoId = :pedidoId")
    DoPedido doPedido(UUID pedidoId);

    // ---- Listas ----

    /** Em aberto e vencidas: as mais antigas primeiro (o formato antigo de {@code GET /financeiro/inadimplentes}). */
    @Query(value = LINHA + FILTRO + "order by c.vencimento asc, c.id asc", countQuery = CONTAGEM + FILTRO)
    Page<LinhaDeCobranca> listarCrescente(boolean todas, CobrancaAluno.Situacao situacao, boolean soVencidas,
            LocalDate hoje, LocalDate de, LocalDate ate, UUID alunoId, UUID responsavelId, Pageable pagina);

    /** Pagas, canceladas e as demais: as mais recentes primeiro. */
    @Query(value = LINHA + FILTRO + "order by c.vencimento desc, c.id desc", countQuery = CONTAGEM + FILTRO)
    Page<LinhaDeCobranca> listarDecrescente(boolean todas, CobrancaAluno.Situacao situacao, boolean soVencidas,
            LocalDate hoje, LocalDate de, LocalDate ate, UUID alunoId, UUID responsavelId, Pageable pagina);

    /** A lista filtrada ({@link #FILTRO_DA_LISTA}), das mais antigas: só abertas, a vencer e/ou vencidas. */
    @Query(value = LINHA + FILTRO_DA_LISTA + "order by c.vencimento asc, c.id asc", countQuery = CONTAGEM_DA_LISTA + FILTRO_DA_LISTA)
    Page<LinhaDeCobranca> filtrarCrescente(boolean filtraSituacoes, Collection<CobrancaAluno.Situacao> situacoes,
            boolean soVencidas, boolean soAVencer, CobrancaAluno.Situacao aberta, LocalDate hoje, LocalDate de, LocalDate ate, UUID alunoId,
            UUID responsavelId, UUID planoId, String forma, boolean busca, String nome, Instant emissaoDe, Instant emissaoAte,
            boolean filtraPagamento, LocalDate pagoDe, LocalDate pagoAte, Pageable pagina);

    /** A lista filtrada ({@link #FILTRO_DA_LISTA}), das mais recentes: as demais combinações. */
    @Query(value = LINHA + FILTRO_DA_LISTA + "order by c.vencimento desc, c.id desc", countQuery = CONTAGEM_DA_LISTA + FILTRO_DA_LISTA)
    Page<LinhaDeCobranca> filtrarDecrescente(boolean filtraSituacoes, Collection<CobrancaAluno.Situacao> situacoes,
            boolean soVencidas, boolean soAVencer, CobrancaAluno.Situacao aberta, LocalDate hoje, LocalDate de, LocalDate ate, UUID alunoId,
            UUID responsavelId, UUID planoId, String forma, boolean busca, String nome, Instant emissaoDe, Instant emissaoAte,
            boolean filtraPagamento, LocalDate pagoDe, LocalDate pagoAte, Pageable pagina);

    @Query(LINHA + "where c.alunoId = :alunoId order by coalesce(c.competencia, c.vencimento) desc, c.id desc")
    List<LinhaDeCobranca> doAluno(UUID alunoId);

    @Query(LINHA + "where c.id = :id")
    Optional<LinhaDeCobranca> linha(UUID id);

    @Query(LINHA + "where c.vencimento between :de and :ate order by c.vencimento asc, c.id asc")
    List<LinhaDeCobranca> paraExportar(LocalDate de, LocalDate ate);

    /** As cobranças da consultoria entre os ids dados (id de outra consultoria some: o {@code @TenantId} filtra), no mesmo corte da exportação. */
    @Query(LINHA + "where c.id in :ids order by c.vencimento asc, c.id asc")
    List<LinhaDeCobranca> paraExportarPorIds(Collection<UUID> ids);

    /** Os totais do mesmo filtro da lista ({@link #FILTRO_DA_LISTA}), uma linha só; {@code fora} = situações que não entram. */
    @Query(TOTAIS + FILTRO_DA_LISTA + "and c.situacao not in :fora")
    TotaisDaLista totais(boolean filtraSituacoes, Collection<CobrancaAluno.Situacao> situacoes, boolean soVencidas,
            boolean soAVencer, CobrancaAluno.Situacao aberta, CobrancaAluno.Situacao paga, Collection<CobrancaAluno.Situacao> fora,
            LocalDate hoje, LocalDate de, LocalDate ate, UUID alunoId, UUID responsavelId, UUID planoId, String forma,
            boolean busca, String nome, Instant emissaoDe, Instant emissaoAte, boolean filtraPagamento, LocalDate pagoDe,
            LocalDate pagoAte);

    /** Quantas em cada segmento, com o mesmo filtro da lista ({@link #FILTRO_DA_LISTA}); as três flags de situação vêm falsas. */
    @Query(CONTAGENS_POR_SEGMENTO + FILTRO_DA_LISTA)
    ContagensPorSegmento contarPorSegmento(boolean filtraSituacoes, Collection<CobrancaAluno.Situacao> situacoes, boolean soVencidas,
            boolean soAVencer, CobrancaAluno.Situacao aberta, CobrancaAluno.Situacao paga, LocalDate hoje, LocalDate de, LocalDate ate,
            UUID alunoId, UUID responsavelId, UUID planoId, String forma, boolean busca, String nome, Instant emissaoDe,
            Instant emissaoAte, boolean filtraPagamento, LocalDate pagoDe, LocalDate pagoAte);

    interface QuantidadeNoMes {
        int getAno();

        int getMes();

        long getQuantidade();
    }

    /** Os meses com cobrança no mesmo filtro da lista ({@link #FILTRO_DA_LISTA}), do mais antigo para o mais novo. */
    @Query(CONTAGEM_POR_MES + FILTRO_DA_LISTA + "group by extract(year from c.vencimento), extract(month from c.vencimento) "
            + "order by extract(year from c.vencimento), extract(month from c.vencimento)")
    List<QuantidadeNoMes> contarPorMes(boolean filtraSituacoes, Collection<CobrancaAluno.Situacao> situacoes,
            boolean soVencidas, boolean soAVencer, CobrancaAluno.Situacao aberta, LocalDate hoje, LocalDate de, LocalDate ate,
            UUID alunoId, UUID responsavelId, UUID planoId, String forma, boolean busca, String nome, Instant emissaoDe,
            Instant emissaoAte, boolean filtraPagamento, LocalDate pagoDe, LocalDate pagoAte);

    // ---- Agregados (números e painel) ----

    /** Abertas por vencimento: a vencer, em atraso e os próximos 7 e 30 dias. */
    @Query("select sum(c.valorCentavos) as total, count(c) as quantidade from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao = :aberta and c.vencimento between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    Soma abertasPorVencimento(CobrancaAluno.Situacao aberta, LocalDate de, LocalDate ate, UUID responsavelId);

    /**
     * Tudo o que foi cobrado no intervalo de vencimento, menos as situações {@code fora} (cancelada e renegociada: a original
     * renegociada vira as parcelas do acordo e contaria em dobro): a base da inadimplência. A linha de um parcial soma no valor,
     * mas não na quantidade: é pedaço de uma cobrança já contada.
     */
    @Query("select sum(c.valorCentavos) as total, count(case when c.parcialDeId is null then 1 end) as quantidade "
            + "from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao not in :fora and c.vencimento between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    Soma cobradoPorVencimento(Collection<CobrancaAluno.Situacao> fora, LocalDate de, LocalDate ate, UUID responsavelId);

    @Query("select sum(c.valorCentavos) as total, count(c) as quantidade from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao = :paga and c.pagoEm between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    Soma pagasPorPagamento(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);

    /** Só o tipo dado: pagantes e valor médio contam mensalidade (e o parcial dela, V631); a saída entra em recebido, não aqui (P6). */
    @Query("select sum(c.valorCentavos) as total, count(c) as quantidade from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao = :paga "
            + "and (c.tipo = :tipo or (c.parcialDeId is not null and c.contratacaoId is not null)) and c.pagoEm between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    Soma pagasPorPagamentoDoTipo(CobrancaAluno.Situacao paga, CobrancaAluno.Tipo tipo, LocalDate de, LocalDate ate,
            UUID responsavelId);

    @Query("select count(distinct c.alunoId) from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :paga and (c.tipo = :tipo or (c.parcialDeId is not null and c.contratacaoId is not null)) "
            + "and c.pagoEm between :de and :ate and (:responsavelId is null or a.responsavelId = :responsavelId)")
    long alunosQuePagaramDoTipo(CobrancaAluno.Situacao paga, CobrancaAluno.Tipo tipo, LocalDate de, LocalDate ate,
            UUID responsavelId);

    @Query("select extract(year from c.pagoEm) as ano, extract(month from c.pagoEm) as mes, "
            + "sum(c.valorCentavos) as total from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :paga and c.pagoEm between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) "
            + "group by extract(year from c.pagoEm), extract(month from c.pagoEm)")
    List<SomaMensal> recebidoPorMes(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);

    @Query("select extract(year from c.vencimento) as ano, extract(month from c.vencimento) as mes, "
            + "sum(c.valorCentavos) as total from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :aberta and c.vencimento between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) "
            + "group by extract(year from c.vencimento), extract(month from c.vencimento)")
    List<SomaMensal> previstoPorMes(CobrancaAluno.Situacao aberta, LocalDate de, LocalDate ate, UUID responsavelId);

    @Query("select c.forma as forma, count(c) as quantidade, sum(c.valorCentavos) as total from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao = :paga and c.pagoEm between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) group by c.forma order by c.forma")
    List<PorForma> pagasPorForma(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);

    @Query("select p.id as planoId, p.nome as nome, count(c) as quantidade, sum(c.valorCentavos) as total "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "join ContratacaoAluno k on k.id = c.contratacaoId "
            + "join PlanoComercial p on p.id = k.planoComercialId "
            + "where c.situacao = :paga and c.pagoEm between :de and :ate "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) group by p.id, p.nome order by p.nome, p.id")
    List<PorPlano> pagasPorPlano(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);

    /** O complemento de {@link #pagasPorPlano}: as pagas sem contratação (avulsa e acordo), que não têm plano. */
    @Query("select sum(c.valorCentavos) as total, count(c) as quantidade from CobrancaAluno c "
            + "join Aluno a on a.id = c.alunoId where c.situacao = :paga and c.contratacaoId is null "
            + "and c.pagoEm between :de and :ate and (:responsavelId is null or a.responsavelId = :responsavelId)")
    Soma pagasSemContratacao(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);

    /** Base do repasse: as mesmas pagas do "Recebido", por aluno, com o responsável de hoje (nulo = sem responsável). */
    interface PagasDoAluno {
        UUID getAlunoId();

        UUID getResponsavelId();

        long getTotal();
    }

    @Query("select a.id as alunoId, a.responsavelId as responsavelId, sum(c.valorCentavos) as total "
            + "from CobrancaAluno c join Aluno a on a.id = c.alunoId "
            + "where c.situacao = :paga and c.pagoEm between :de and :ate group by a.id, a.responsavelId")
    List<PagasDoAluno> pagasPorAluno(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate);

    /** Os dias com pagamento até {@code ate}: em que meses houve recebimento (repasse). */
    @Query("select distinct c.pagoEm from CobrancaAluno c where c.situacao = :paga and c.pagoEm <= :ate")
    List<LocalDate> diasComPagamento(CobrancaAluno.Situacao paga, LocalDate ate);

    long countByContaIdIsNullAndSituacao(CobrancaAluno.Situacao situacao);

    /** Quantas das ids são cobranças desta consultoria. */
    long countByIdIn(Collection<UUID> ids);

    /** As escolhidas uma a uma entre as pagas sem conta. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaAluno c set c.contaId = :contaId, c.versao = c.versao + 1 where c.consultoriaId = :consultoriaId "
            + "and c.id in :ids and c.contaId is null and c.situacao = :paga")
    int definirContaNasEscolhidas(UUID consultoriaId, UUID contaId, CobrancaAluno.Situacao paga, Collection<UUID> ids);

    /** O lote do que ficou "Sem conta": {@code provedor} e {@code forma} nulos não filtram. Repete a consultoria no filtro. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update CobrancaAluno c set c.contaId = :contaId, c.versao = c.versao + 1 where c.consultoriaId = :consultoriaId "
            + "and c.contaId is null and c.situacao = :paga and c.pagoEm between :de and :ate "
            + "and (:provedor is null or c.provedor = :provedor) and (:forma is null or c.forma = :forma)")
    int definirContaNasSemConta(UUID consultoriaId, UUID contaId, CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate,
                                String provedor, FormaDePagamento forma);

    interface LiquidoDoPeriodo {
        /** Soma dos líquidos informados. */
        Long getLiquido();

        /** Quantas cobranças têm líquido informado. */
        Long getComLiquido();

        Long getTotal();
    }

    /** Das pagas no período: o líquido informado, já sem a retenção da plataforma, e quantas existem. */
    @Query("select sum(case when c.valorLiquidoCentavos is not null "
            + "then c.valorLiquidoCentavos - coalesce(c.retencaoCentavos, 0) else 0 end) as liquido, "
            + "sum(case when c.valorLiquidoCentavos is not null then 1 else 0 end) as comLiquido, count(c) as total "
            + "from CobrancaAluno c, Aluno a where a.id = c.alunoId and c.situacao = :paga "
            + "and c.pagoEm between :de and :ate and (:responsavelId is null or a.responsavelId = :responsavelId)")
    LiquidoDoPeriodo liquidoDasPagas(CobrancaAluno.Situacao paga, LocalDate de, LocalDate ate, UUID responsavelId);
}
