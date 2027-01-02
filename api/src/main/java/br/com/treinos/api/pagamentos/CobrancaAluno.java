package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Transient;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.OptimisticLock;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Uma cobrança por competência da contratação. {@code VENCIDA} não existe como situação: é ABERTA com vencimento anterior a
 * hoje (Brasília), calculada por {@link #vencida(LocalDate)}. O valor é sempre o da contratação, nunca do cliente.
 * {@code observacao} e {@code motivo} são texto do treinador: nunca em log, e a anonimização os apaga.
 */
@Entity
@EntityListeners(OrfasDoAsaasNaFila.class)
@Table(name = "cobranca_aluno")
public class CobrancaAluno {

    /**
     * RENEGOCIADA (V094) é a original que virou parcelas de um acordo: o dinheiro segue devido nas parcelas, então ela fica fora de
     * totais, vencido e lembretes, mas continua cobrindo a competência (a mensalidade renegociada não é gerada de novo).
     */
    public enum Situacao { ABERTA, PAGA, CANCELADA, ESTORNADA, CONTESTADA, RENEGOCIADA }

    /**
     * MENSALIDADE é a cobrança do período; SAIDA é a cobrança de saída antes do tempo mínimo (V074), uma viva por contratação;
     * AVULSA (V087) é a que o treinador lança direto ao aluno, sem contratação nem competência, com descrição e valor do corpo.
     * RENEGOCIACAO (V094) é a parcela de um acordo: como a avulsa (sem contratação nem competência), mas com descrição fixa do servidor.
     */
    public enum Tipo { MENSALIDADE, SAIDA, AVULSA, RENEGOCIACAO }

    /**
     * O dinheiro não ficou: cancelada e estornada não cobrem período (a contestada cobre, até o banco decidir). A RENEGOCIADA também
     * cobre: o valor foi para as parcelas do acordo, e a competência não nasce de novo. A que já recebeu parte cobre em qualquer
     * situação ({@link #cobrePeriodo()}): cobrar o período de novo seria cobrar a mais.
     */
    public static final Set<Situacao> NAO_COBREM_PERIODO = Set.of(Situacao.CANCELADA, Situacao.ESTORNADA);

    /** As cobranças que um contrato fechado (V098) liga à contratação: a entrada, as parcelas e os pagamentos do saldo (a multa de saída fica de fora). */
    public static final Set<Tipo> DO_CONTRATO = Set.of(Tipo.AVULSA, Tipo.RENEGOCIACAO);

    /** Provedor da baixa manual do treinador. */
    public static final String MANUAL = "MANUAL";

    /** No lugar da descrição da avulsa depois da anonimização do aluno (o treinador pode ter escrito o nome dele nela). */
    static final String DESCRICAO_ANONIMIZADA = "Cobrança avulsa";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    /** Nulo na AVULSA e na RENEGOCIACAO comuns; o contrato fechado (V098) liga as suas à contratação. */
    @Column(name = "contratacao_id", updatable = false)
    private UUID contratacaoId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    /** Nula só na AVULSA (CHECK da V087). */
    @Column(updatable = false)
    private LocalDate competencia;
    /** Texto do treinador, só da AVULSA (nulo nas outras): nunca em log nem auditoria; a anonimização o troca por texto fixo. */
    private String descricao;
    /** O acordo (V094): nas originais RENEGOCIADA e nas parcelas RENEGOCIACAO; nulo nas demais e nas originais reabertas ao desfazer. */
    @Column(name = "acordo_id")
    private UUID acordoId;
    /** Só da AVULSA gerada pelo app (V090): o UUID do pedido (idempotência da geração) e a posição da parcela, 1 a 12. Não é dado pessoal. */
    @Column(name = "pedido_id", updatable = false)
    private UUID pedidoId;
    @Column(updatable = false)
    private Short parcela;
    @Column(name = "valor_centavos", nullable = false)
    private long valorCentavos;
    @Column(nullable = false)
    private LocalDate vencimento;
    /** V124: o valor e o vencimento de antes da primeira mudança (desconto, novo vencimento); nulos = nunca ajustada. */
    @Column(name = "valor_original_centavos")
    private Long valorOriginalCentavos;
    @Column(name = "vencimento_original")
    private LocalDate vencimentoOriginal;
    /** V631: na linha paga de um pagamento parcial, a cobrança que segue aberta com o resto; nulo nas demais. */
    @Column(name = "parcial_de_id", updatable = false)
    private UUID parcialDeId;
    /** V631: quanto esta cobrança já recebeu em partes (cada uma numa linha própria); nulo = nada. */
    @Column(name = "recebido_em_parte_centavos")
    private Long recebidoEmParteCentavos;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Tipo tipo;
    @Enumerated(EnumType.STRING)
    private FormaDePagamento forma;
    @Column(nullable = false)
    private String provedor;
    @Column(name = "id_externo")
    private String idExterno;
    @OptimisticLock(excluded = true)
    @Column(name = "asaas_cobranca_id", length = 60)
    private String asaasCobrancaId;
    /** Cobranças do Asaas que esta mudança deixou órfãs (ainda pagáveis lá): {@link OrfasDoAsaasNaFila} as enfileira no flush. */
    @Transient
    private final List<String> asaasOrfas = new ArrayList<>();
    @Column(name = "valor_liquido_centavos")
    private Long valorLiquidoCentavos;
    /** A parte da plataforma (split) na cobrança criada no Asaas; vale só enquanto essa cobrança vale. */
    @OptimisticLock(excluded = true)
    @Column(name = "retencao_centavos")
    private Long retencaoCentavos;
    @Column(name = "pago_em")
    private LocalDate pagoEm;
    /** A conta em que o pagamento entrou, gravada na baixa; nula = "Sem conta" (fora dos saldos). */
    @Column(name = "conta_id")
    private UUID contaId;
    @Column(name = "baixa_por")
    private UUID baixaPor;
    private String observacao;
    private String motivo;
    // O link é metadado do provedor, não edição do treinador: gerá-lo não sobe a versão (senão a folha aberta da cobrança tomaria 409).
    @OptimisticLock(excluded = true)
    @Column(name = "link_url")
    private String linkUrl;
    @OptimisticLock(excluded = true)
    @Column(name = "link_slug")
    private String linkSlug;
    @OptimisticLock(excluded = true)
    @Column(name = "link_valor_centavos")
    private Long linkValorCentavos;
    @OptimisticLock(excluded = true)
    @Column(name = "link_gerado_em")
    private Instant linkGeradoEm;
    /** Quando o link vence no provedor; nulo = não vence (o link sem API Key). */
    @OptimisticLock(excluded = true)
    @Column(name = "link_valido_ate")
    private Instant linkValidoAte;
    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;
    @Version
    private Long versao;

    protected CobrancaAluno() {
    }

    CobrancaAluno(ContratacaoAluno contratacao, LocalDate competencia, LocalDate vencimento) {
        this.contratacaoId = contratacao.getId();
        this.alunoId = contratacao.getAlunoId();
        this.competencia = competencia;
        this.valorCentavos = contratacao.getValorCentavos();
        this.vencimento = vencimento;
        this.situacao = Situacao.ABERTA;
        this.tipo = Tipo.MENSALIDADE;
        this.provedor = MANUAL;
    }

    /** O mesmo filtro das consultas de período do {@link CobrancaAlunoRepository}. */
    boolean cobrePeriodo() {
        return recebidoEmParteCentavos != null || !NAO_COBREM_PERIODO.contains(situacao);
    }

    /** Cobrança de saída: o valor é o confirmado no encerramento (não o da contratação) e a competência é a data dele. */
    static CobrancaAluno saida(ContratacaoAluno contratacao, LocalDate competencia, LocalDate vencimento,
                               long valorCentavos) {
        CobrancaAluno c = new CobrancaAluno(contratacao, competencia, vencimento);
        c.tipo = Tipo.SAIDA;
        c.valorCentavos = valorCentavos;
        return c;
    }

    /** Cobrança avulsa: sem contratação nem competência; valor e descrição vêm do treinador (D5, exceção à regra do valor do servidor). */
    static CobrancaAluno avulsa(UUID pedidoId, UUID alunoId, int parcela, String descricao, long valorCentavos,
                                LocalDate vencimento) {
        CobrancaAluno c = new CobrancaAluno();
        c.pedidoId = pedidoId;
        c.parcela = (short) parcela;
        c.alunoId = alunoId;
        c.descricao = descricao;
        c.valorCentavos = valorCentavos;
        c.vencimento = vencimento;
        c.situacao = Situacao.ABERTA;
        c.tipo = Tipo.AVULSA;
        c.provedor = MANUAL;
        return c;
    }

    /** Parcela de um acordo: sem contratação nem competência; a descrição é fixa do servidor e valor e vencimento vêm da conta dele (D14). */
    static CobrancaAluno renegociacao(UUID acordoId, UUID alunoId, String descricao, long valorCentavos, LocalDate vencimento) {
        CobrancaAluno c = new CobrancaAluno();
        c.acordoId = acordoId;
        c.alunoId = alunoId;
        c.descricao = descricao;
        c.valorCentavos = valorCentavos;
        c.vencimento = vencimento;
        c.situacao = Situacao.ABERTA;
        c.tipo = Tipo.RENEGOCIACAO;
        c.provedor = MANUAL;
        return c;
    }

    /**
     * Liga a cobrança AVULSA ou RENEGOCIACAO recém-criada a um contrato fechado (V098). Só antes de gravar (a coluna não é atualizável);
     * a FK composta do banco garante que a contratação é do mesmo aluno e da mesma consultoria.
     */
    CobrancaAluno ligadaAoContrato(UUID contratacaoId) {
        this.contratacaoId = contratacaoId;
        return this;
    }

    /** A entrada do contrato: AVULSA sem pedido nem parcela (não é lote do app), com descrição fixa do servidor. */
    static CobrancaAluno entradaDoContrato(UUID alunoId, String descricao, long valorCentavos, LocalDate vencimento) {
        CobrancaAluno c = avulsa(null, alunoId, 1, descricao, valorCentavos, vencimento);
        c.pedidoId = null;
        c.parcela = null;
        return c;
    }

    /**
     * A linha paga de um pagamento parcial: AVULSA sem competência (não ocupa a vaga da mensalidade nem entra na geração), com a
     * contratação e o vencimento da original, para o plano e o mês baterem nas listas. Quem chama dá a baixa em seguida.
     */
    static CobrancaAluno parcialDe(CobrancaAluno original, UUID pedidoId, String descricao, long valorCentavos) {
        CobrancaAluno c = avulsa(pedidoId, original.alunoId, 1, descricao, valorCentavos, original.vencimento);
        c.contratacaoId = original.contratacaoId;
        c.parcialDeId = original.id;
        return c;
    }

    /**
     * Entrou parte do valor: a cobrança segue aberta com o resto, no mesmo vencimento. Numa já ajustada o original baixa junto (a
     * diferença continua sendo o desconto). O link e a cobrança do provedor eram do valor antigo e saem.
     */
    void receberParte(long parte) {
        mudarPorParte(-parte);
    }

    /** Desfazer o parcial: o valor volta para a cobrança. */
    void devolverParte(long parte) {
        mudarPorParte(parte);
    }

    /**
     * A parte foi estornada com esta já fora de aberto: sai do recebido sem voltar ao valor (estorno não recria dívida), então o
     * período deixa de contar como coberto quando nada ficou com o treinador. O original guarda o valor cheio, como num desconto:
     * se esta for reaberta, o reajuste do plano não a refaz.
     */
    void estornarParte(long parte) {
        valorOriginalCentavos = (valorOriginalCentavos == null ? valorCentavos : valorOriginalCentavos) + parte;
        long recebido = recebidoEmParteCentavos - parte;
        recebidoEmParteCentavos = recebido > 0 ? recebido : null;
    }

    private void mudarPorParte(long delta) {
        orfanarAsaas();
        valorCentavos += delta;
        if (valorOriginalCentavos != null) {
            valorOriginalCentavos += delta;
        }
        long recebido = (recebidoEmParteCentavos == null ? 0 : recebidoEmParteCentavos) - delta;
        recebidoEmParteCentavos = recebido > 0 ? recebido : null;
        ajustada(null);
    }

    /**
     * Valor e vencimento novos de uma aberta ainda não vencida (alteração da contratação). A data volta a ser a da contratação e o
     * vencimento original some ("vencia em" ficaria falso). A que recebeu desconto ({@code valorOriginalCentavos} preenchido) guarda o
     * valor dado pelo treinador e o original dele: o reajuste do plano não desfaz um desconto. A que recebeu parte guarda o resto.
     */
    void reajustar(long valorCentavos, LocalDate vencimento) {
        if (valorOriginalCentavos == null && recebidoEmParteCentavos == null) {
            if (valorCentavos != this.valorCentavos) {
                orfanarAsaas();
            }
            this.valorCentavos = valorCentavos;
        }
        this.vencimento = vencimento;
        this.vencimentoOriginal = null;
    }

    /** Reajuste em lote: só o valor muda; o vencimento (e o empurrado) fica e o link do preço antigo sai. */
    void reajustarPeloPlano(long valorCentavos) {
        orfanarAsaas();
        this.valorCentavos = valorCentavos;
        ajustada(null);
    }

    /** Motivo de quem a troca de plano cancelou: só essa a troca seguinte reabre, se a vaga voltar à grade. */
    private static final String CANCELADA_PELA_TROCA = "Plano trocado: a periodicidade mudou.";

    void cancelarPelaTroca() {
        cancelar(CANCELADA_PELA_TROCA);
    }

    boolean canceladaPelaTroca() {
        return situacao == Situacao.CANCELADA && CANCELADA_PELA_TROCA.equals(motivo);
    }

    void reabrirPelaTroca(long valorCentavos, LocalDate vencimento) {
        this.situacao = Situacao.ABERTA;
        this.motivo = null;
        this.valorCentavos = valorCentavos;
        this.vencimento = vencimento;
        this.vencimentoOriginal = null;
        ajustada(null);
    }

    /** Troca de plano: como {@link #reajustar}, e o link do provedor sai. Quem chama só passa aberta sem desconto que muda. */
    void refazerPeloPlano(long valorCentavos, LocalDate vencimento) {
        reajustar(valorCentavos, vencimento);
        ajustada(null);
    }

    /**
     * O vencimento da dívida: o original quando o treinador empurrou a data, senão o atual. Decide o que é "a vencer" ao cancelar
     * por saída (inativar, encerrar contrato) e ao reajustar: a cobrança de período já usado não vira futura por ter a data mudada.
     */
    LocalDate vencimentoDaDivida() {
        return vencimentoOriginal != null ? vencimentoOriginal : vencimento;
    }

    /**
     * Novo vencimento dado pelo treinador (a competência não muda). O original fica guardado só na primeira mudança e o link sai:
     * a validade dele no provedor dependia do vencimento. {@code motivo} nulo mantém o que já estava gravado.
     */
    void mudarVencimento(LocalDate novo, String motivo) {
        if (vencimentoOriginal == null) {
            vencimentoOriginal = vencimento;
        }
        vencimento = novo;
        ajustada(motivo);
    }

    /** Desconto do treinador: {@code valorFinal} é a conta do servidor. O original fica guardado só na primeira vez; o link sai. */
    void darDesconto(long valorFinalCentavos, String motivo) {
        if (valorOriginalCentavos == null) {
            valorOriginalCentavos = valorCentavos;
        }
        valorCentavos = valorFinalCentavos;
        ajustada(motivo);
    }

    private void ajustada(String motivo) {
        linkUrl = null;
        linkSlug = null;
        linkValorCentavos = null;
        linkGeradoEm = null;
        linkValidoAte = null;
        if (motivo != null) {
            this.motivo = motivo;
        }
    }

    /** {@code idExterno} é a transação no provedor (única por consultoria e provedor); nulo na baixa manual. */
    void pagar(String provedor, FormaDePagamento forma, LocalDate pagoEm, UUID baixaPor, String observacao,
               String idExterno) {
        // Baixa que não é do Asaas (manual, InfinitePay, Kiwify): a cobrança do Asaas, se houver, não pode mais ser paga.
        if (!ProvedorAsaas.CODIGO.equals(provedor)) {
            orfanarAsaas();
        }
        this.situacao = Situacao.PAGA;
        this.provedor = provedor;
        this.forma = forma;
        this.pagoEm = pagoEm;
        this.baixaPor = baixaPor;
        this.observacao = observacao;
        this.idExterno = idExterno;
    }

    /**
     * O link de pagamento do provedor, o valor com que foi gerado (conferido na baixa) e até quando vale ({@code validoAte}
     * nulo = não vence); um link novo substitui o antigo.
     */
    void registrarLink(String url, String slug, long valorCentavos, Instant quando, Instant validoAte) {
        this.linkUrl = url;
        this.linkSlug = slug;
        this.linkValorCentavos = valorCentavos;
        this.linkGeradoEm = quando;
        this.linkValidoAte = validoAte;
    }

    /** Volta a baixa manual: a cobrança fica aberta de novo e o motivo do desfazer é guardado. */
    void reabrir(String motivo) {
        this.situacao = Situacao.ABERTA;
        this.forma = null;
        this.pagoEm = null;
        this.contaId = null;
        this.baixaPor = null;
        this.observacao = null;
        this.motivo = motivo;
    }

    /** ABERTA vira RENEGOCIADA; o motivo é texto do treinador (só a equipe vê, nunca o aluno nem o provedor). */
    void renegociar(UUID acordoId, String motivo) {
        orfanarAsaas();
        this.situacao = Situacao.RENEGOCIADA;
        this.acordoId = acordoId;
        this.motivo = motivo;
    }

    /** O acordo foi desfeito: a original volta a ABERTA, sem acordo e sem o motivo da renegociação. */
    void reabrirDoAcordo() {
        this.situacao = Situacao.ABERTA;
        this.acordoId = null;
        this.motivo = null;
    }

    void cancelar(String motivo) {
        orfanarAsaas();
        this.situacao = Situacao.CANCELADA;
        this.motivo = motivo;
    }

    void estornar(String motivo) {
        this.situacao = Situacao.ESTORNADA;
        this.motivo = motivo;
    }

    void contestar(String motivo) {
        this.situacao = Situacao.CONTESTADA;
        this.motivo = motivo;
    }

    /** Contestação resolvida a favor do treinador: volta a PAGA com a mesma baixa; só o motivo muda. */
    void manterPaga(String motivo) {
        this.situacao = Situacao.PAGA;
        this.motivo = motivo;
    }

    /** Anonimização do aluno: observação, motivos e o link do pagador saem; valor, datas e situação ficam. */
    void limparDadosPessoais() {
        this.observacao = null;
        this.motivo = null;
        this.linkUrl = null;
        this.linkSlug = null;
        this.linkValidoAte = null;
        // A descrição do parcial é fixa do servidor: não há o que apagar.
        if (tipo == Tipo.AVULSA && parcialDeId == null) {
            this.descricao = DESCRICAO_ANONIMIZADA;
        }
    }

    /** Troca o id; o anterior, se for outro, fica órfão (a baixa por uma cobrança velha deixa a vigente pagável). */
    void registrarAsaasCobranca(String asaasCobrancaId) {
        if (this.asaasCobrancaId != null && !this.asaasCobrancaId.equals(asaasCobrancaId)) {
            asaasOrfas.add(this.asaasCobrancaId);
        }
        this.asaasCobrancaId = asaasCobrancaId;
    }

    void orfanarAsaas() {
        retencaoCentavos = null;
        if (asaasCobrancaId != null) {
            asaasOrfas.add(asaasCobrancaId);
            asaasCobrancaId = null;
        }
    }

    /** Entrega e esvazia as órfãs pendentes (só o {@link OrfasDoAsaasNaFila}). */
    List<String> retirarAsaasOrfas() {
        List<String> orfas = List.copyOf(asaasOrfas);
        asaasOrfas.clear();
        return orfas;
    }

    void entrouNaConta(UUID contaId) {
        this.contaId = contaId;
    }

    void reter(Long retencaoCentavos) {
        this.retencaoCentavos = retencaoCentavos;
    }

    void registrarValorLiquido(Long valorLiquidoCentavos) {
        if (valorLiquidoCentavos != null && valorLiquidoCentavos >= 0) {
            this.valorLiquidoCentavos = valorLiquidoCentavos;
        }
    }

    public boolean vencida(LocalDate hoje) {
        return situacao == Situacao.ABERTA && vencimento.isBefore(hoje);
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getContratacaoId() { return contratacaoId; }
    public UUID getAlunoId() { return alunoId; }
    public LocalDate getCompetencia() { return competencia; }
    public String getDescricao() { return descricao; }
    public UUID getAcordoId() { return acordoId; }
    public long getValorCentavos() { return valorCentavos; }
    public LocalDate getVencimento() { return vencimento; }
    public Long getValorOriginalCentavos() { return valorOriginalCentavos; }
    public LocalDate getVencimentoOriginal() { return vencimentoOriginal; }
    public UUID getParcialDeId() { return parcialDeId; }
    public Long getRecebidoEmParteCentavos() { return recebidoEmParteCentavos; }
    public Situacao getSituacao() { return situacao; }
    public Tipo getTipo() { return tipo; }
    public FormaDePagamento getForma() { return forma; }
    public String getProvedor() { return provedor; }
    public String getIdExterno() { return idExterno; }
    public String getAsaasCobrancaId() { return asaasCobrancaId; }
    public Long getValorLiquidoCentavos() { return valorLiquidoCentavos; }
    public LocalDate getPagoEm() { return pagoEm; }
    public UUID getContaId() { return contaId; }
    public UUID getBaixaPor() { return baixaPor; }
    public String getObservacao() { return observacao; }
    public String getMotivo() { return motivo; }
    public String getLinkUrl() { return linkUrl; }
    public String getLinkSlug() { return linkSlug; }
    public Long getLinkValorCentavos() { return linkValorCentavos; }
    public Instant getLinkGeradoEm() { return linkGeradoEm; }
    public Instant getLinkValidoAte() { return linkValidoAte; }
    public Instant getCriadoEm() { return criadoEm; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "CobrancaAluno[" + id + "]";
    }
}
