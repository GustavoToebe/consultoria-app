package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.Generated;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.annotations.TenantId;
import org.hibernate.generator.EventType;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * O plano comercial contratado por um aluno. Uma vigente (ATIVA ou PAUSADA) por aluno, garantida pelo banco. O valor é o
 * da contratação (o do plano, ou outro com {@code motivoValor}); toda cobrança nasce com ele. {@code motivoValor} é texto
 * do treinador: nunca em log, e a anonimização o apaga.
 */
@Entity
@Table(name = "contratacao_aluno")
public class ContratacaoAluno {

    public enum Situacao { ATIVA, PAUSADA, ENCERRADA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "plano_comercial_id", nullable = false)
    private UUID planoComercialId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private PeriodoDoPlano periodicidade;
    @Column(name = "valor_centavos", nullable = false)
    private long valorCentavos;
    @Column(name = "motivo_valor")
    private String motivoValor;
    @Column(nullable = false, updatable = false)
    private LocalDate inicio;
    /** De onde as competências são contadas; a retomada de uma pausa a recoloca. */
    @Column(nullable = false)
    private LocalDate ancora;
    @Column(name = "dia_vencimento", nullable = false)
    private int diaVencimento;
    /** Fim do tempo mínimo (início + N meses do plano, ou o que o treinador pôs); nulo = sem mínimo. Só data, nada pessoal. */
    @Column(name = "minimo_ate")
    private LocalDate minimoAte;
    /** V098: RECORRENTE é o de sempre; nos modos fechados o contrato tem {@code valorTotalCentavos} e nenhuma mensalidade. */
    @Enumerated(EnumType.STRING)
    @Column(name = "modo_cobranca", nullable = false, updatable = false)
    private ModoDeCobranca modoCobranca = ModoDeCobranca.RECORRENTE;
    /** Só nos modos fechados (nulo no recorrente); {@code valorCentavos} guarda o mesmo número. */
    @Column(name = "valor_total_centavos", updatable = false)
    private Long valorTotalCentavos;
    /** V631: desconto pendente nas próximas mensalidades a gerar (valor ou percentual). {@code descontoMotivo} nunca em log. */
    @Column(name = "desconto_valor_centavos")
    private Long descontoValorCentavos;
    @Column(name = "desconto_percentual", precision = 5, scale = 2)
    private BigDecimal descontoPercentual;
    @Column(name = "desconto_quantidade")
    private Short descontoQuantidade;
    /** Consumir uma não sobe a versão: a rotina e o adiantar não podem transformar o segundo toque em conflito. */
    @OptimisticLock(excluded = true)
    @Column(name = "desconto_restantes")
    private Short descontoRestantes;
    @Column(name = "desconto_motivo", length = 300)
    private String descontoMotivo;
    @Column(name = "desconto_pedido_id")
    private UUID descontoPedidoId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao;
    @Column(name = "encerrada_em")
    private Instant encerradaEm;
    /** Do {@code default now()} da coluna; o Hibernate lê de volta no insert, para a resposta de criação já trazer. */
    @Generated(event = EventType.INSERT)
    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;
    @Version
    private Long versao;

    protected ContratacaoAluno() {
    }

    ContratacaoAluno(UUID alunoId, PlanoComercial plano, long valorCentavos, String motivoValor, LocalDate inicio,
                     int diaVencimento) {
        this.alunoId = alunoId;
        this.planoComercialId = plano.getId();
        this.periodicidade = plano.getPeriodicidade();
        this.valorCentavos = valorCentavos;
        this.motivoValor = motivoValor;
        this.inicio = inicio;
        this.ancora = inicio;
        this.diaVencimento = diaVencimento;
        this.situacao = Situacao.ATIVA;
    }

    /** Contrato fechado: chamado logo depois de criar, antes de gravar. O valor da contratação é o total. */
    void comoContrato(ModoDeCobranca modo, long valorTotalCentavos) {
        this.modoCobranca = modo;
        this.valorTotalCentavos = valorTotalCentavos;
    }

    void alterar(long valorCentavos, String motivoValor, int diaVencimento, LocalDate minimoAte) {
        this.valorCentavos = valorCentavos;
        this.motivoValor = motivoValor;
        this.diaVencimento = diaVencimento;
        this.minimoAte = minimoAte;
    }

    /** Reajuste em lote: só quem paga o preço do plano (sem motivo) chega aqui. */
    void reajustar(long valorCentavos) {
        this.valorCentavos = valorCentavos;
    }

    /** Troca de plano: plano, periodicidade, condições e a âncora da grade nova; início e situação não mudam. */
    void trocarPlano(PlanoComercial plano, long valorCentavos, String motivoValor, int diaVencimento, LocalDate minimoAte,
                     LocalDate ancora) {
        this.planoComercialId = plano.getId();
        this.periodicidade = plano.getPeriodicidade();
        this.ancora = ancora;
        alterar(valorCentavos, motivoValor, diaVencimento, minimoAte);
    }

    /** Contratar copia o mínimo do plano; o plano alterado depois não muda a contratação (como o valor). */
    void definirMinimo(LocalDate minimoAte) {
        this.minimoAte = minimoAte;
    }

    /** {@code restantes} das {@code quantidade} ficam para as próximas geradas; o resto já foi aplicado nas abertas. */
    void definirDesconto(Long valorCentavos, BigDecimal percentual, int quantidade, int restantes, String motivo, UUID pedidoId) {
        this.descontoValorCentavos = valorCentavos;
        this.descontoPercentual = percentual;
        this.descontoQuantidade = (short) quantidade;
        this.descontoRestantes = (short) restantes;
        this.descontoMotivo = motivo;
        this.descontoPedidoId = pedidoId;
    }

    void consumirDesconto() {
        this.descontoRestantes = (short) (descontoRestantes - 1);
    }

    /** Tira o pendente; o pedido fica, para o toque repetido não aplicar de novo. */
    void cancelarDesconto() {
        this.descontoValorCentavos = null;
        this.descontoPercentual = null;
        this.descontoQuantidade = null;
        this.descontoRestantes = null;
        this.descontoMotivo = null;
    }

    boolean temDescontoPendente() {
        return descontoRestantes != null && descontoRestantes > 0;
    }

    /** Quanto a próxima mensalidade de {@code valor} fica; nulo se o desconto a zeraria (não se aplica). */
    Long valorComDesconto(long valor) {
        long desconto = descontoValorCentavos != null ? descontoValorCentavos
                : BigDecimal.valueOf(valor).multiply(descontoPercentual)
                        .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP).longValueExact();
        long fim = valor - desconto;
        return fim >= 1 && desconto > 0 ? fim : null;
    }

    void pausar() {
        this.situacao = Situacao.PAUSADA;
    }

    /** Recomeça na âncora dada (hoje, ou depois do último período pago): o período pausado não é cobrado. */
    void retomar(LocalDate novaAncora) {
        this.situacao = Situacao.ATIVA;
        this.ancora = novaAncora;
    }

    void encerrar(Instant quando) {
        this.situacao = Situacao.ENCERRADA;
        this.encerradaEm = quando;
    }

    /** Anonimização do aluno: o texto livre do treinador sobre o valor sai; valores, datas e situação ficam. */
    void limparDadosPessoais() {
        this.motivoValor = null;
        this.descontoMotivo = null;
    }

    /** Gera mensalidade todo período: modo recorrente e plano que não é parcela única. Contrato fechado nunca gera. */
    public boolean recorrente() {
        return modoCobranca == ModoDeCobranca.RECORRENTE && periodicidade.recorrente();
    }

    public boolean fechado() {
        return modoCobranca.fechado();
    }

    public boolean isVigente() {
        return situacao != Situacao.ENCERRADA;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getPlanoComercialId() { return planoComercialId; }
    public PeriodoDoPlano getPeriodicidade() { return periodicidade; }
    public long getValorCentavos() { return valorCentavos; }
    public String getMotivoValor() { return motivoValor; }
    public LocalDate getInicio() { return inicio; }
    public LocalDate getAncora() { return ancora; }
    public int getDiaVencimento() { return diaVencimento; }
    public LocalDate getMinimoAte() { return minimoAte; }
    public ModoDeCobranca getModoCobranca() { return modoCobranca; }
    public Long getValorTotalCentavos() { return valorTotalCentavos; }
    public Long getDescontoValorCentavos() { return descontoValorCentavos; }
    public BigDecimal getDescontoPercentual() { return descontoPercentual; }
    public Short getDescontoQuantidade() { return descontoQuantidade; }
    public Short getDescontoRestantes() { return descontoRestantes; }
    public String getDescontoMotivo() { return descontoMotivo; }
    public UUID getDescontoPedidoId() { return descontoPedidoId; }
    public Situacao getSituacao() { return situacao; }
    public Instant getEncerradaEm() { return encerradaEm; }
    public Instant getCriadoEm() { return criadoEm; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "ContratacaoAluno[" + id + "]";
    }
}
