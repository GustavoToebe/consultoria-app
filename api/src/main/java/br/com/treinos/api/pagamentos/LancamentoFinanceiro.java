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
import org.hibernate.annotations.TenantId;
import org.hibernate.generator.EventType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entrada ou saída avulsa da consultoria (não vem de cobrança, não tem aluno). A descrição é texto do treinador: nunca em
 * log nem em auditoria.
 */
@Entity
@Table(name = "lancamento_financeiro")
public class LancamentoFinanceiro {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private LocalDate data;
    @Column(nullable = false)
    private String descricao;
    @Column(name = "valor_centavos", nullable = false)
    private long valorCentavos;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoDeLancamento tipo;
    private String categoria;
    @Enumerated(EnumType.STRING)
    private SituacaoDeLancamento situacao;
    /** O vencimento de quem nasceu a pagar; continua depois de pago, quando {@link #data} vira a data do pagamento. */
    private LocalDate vencimento;
    @Column(name = "categoria_id")
    private UUID categoriaId;
    @Column(name = "conta_id")
    private UUID contaId;
    @Column(name = "para_quem")
    private String paraQuem;
    @Enumerated(EnumType.STRING)
    private FormaDePagamento forma;
    private String observacao;
    /** O valor de antes de "Marcar como paga" com outro valor; o "Desfazer" o devolve. */
    @Column(name = "valor_previsto_centavos")
    private Long valorPrevistoCentavos;
    @Column(name = "comprovante_id")
    private UUID comprovanteId;
    @Column(name = "comprovante_tipo")
    private String comprovanteTipo;
    @Column(name = "pedido_id", updatable = false)
    private UUID pedidoId;
    @Column(name = "serie_id")
    private UUID serieId;
    @Column(name = "serie_numero")
    private Integer serieNumero;
    @Column(name = "criado_por", updatable = false)
    private UUID criadoPor;
    /** Do {@code default now()} da coluna; o Hibernate lê de volta no insert, para a resposta de criação já trazer. */
    @Generated(event = EventType.INSERT)
    @Column(name = "criado_em", insertable = false, updatable = false)
    private Instant criadoEm;
    @Version
    private Long versao;

    protected LancamentoFinanceiro() {
    }

    LancamentoFinanceiro(UUID criadoPor) {
        this.criadoPor = criadoPor;
    }

    /** O que descreve o lançamento, sem as datas: o mesmo que a série copia para a próxima. */
    record Conteudo(TipoDeLancamento tipo, String descricao, long valorCentavos, UUID categoriaId, String categoria,
                    UUID contaId, String paraQuem, FormaDePagamento forma, String observacao) {

        Conteudo semConta() {
            return new Conteudo(tipo, descricao, valorCentavos, categoriaId, categoria, null, paraQuem, forma, observacao);
        }

        @Override
        public String toString() {
            return "Conteudo[tipo=" + tipo + "]";
        }
    }

    void preencher(Conteudo c) {
        this.tipo = c.tipo();
        this.descricao = c.descricao();
        // Valor digitado de novo vale por si: não há mais previsto a devolver.
        if (c.valorCentavos() != this.valorCentavos) {
            this.valorPrevistoCentavos = null;
        }
        this.valorCentavos = c.valorCentavos();
        this.categoriaId = c.categoriaId();
        this.categoria = c.categoria();
        this.contaId = c.contaId();
        this.paraQuem = c.paraQuem();
        this.forma = c.forma();
        this.observacao = c.observacao();
    }

    /** Dinheiro que já saiu ou entrou em {@code data}. O vencimento anterior, se havia, fica guardado. */
    void pago(LocalDate data) {
        this.situacao = SituacaoDeLancamento.PAGO;
        this.data = data;
    }

    void aPagar(LocalDate vencimento) {
        this.situacao = SituacaoDeLancamento.A_PAGAR;
        this.data = vencimento;
        this.vencimento = vencimento;
        // Voltou a "a pagar" por qualquer caminho: o valor que está aqui é o previsto.
        this.valorPrevistoCentavos = null;
    }

    /** "Marcar como paga": a data, o valor e a conta confirmados, só nesta ocorrência. */
    void marcarPago(LocalDate em, long valor, UUID conta) {
        if (valor != valorCentavos) {
            this.valorPrevistoCentavos = valorCentavos;
            this.valorCentavos = valor;
        }
        this.contaId = conta;
        pago(em);
    }

    void desfazerPagamento() {
        if (valorPrevistoCentavos != null) {
            this.valorCentavos = valorPrevistoCentavos;
            this.valorPrevistoCentavos = null;
        }
        aPagar(vencimento);
    }

    void tirarConta() {
        this.contaId = null;
    }

    void pedido(UUID pedidoId) {
        this.pedidoId = pedidoId;
    }

    void naSerie(UUID serieId, int numero) {
        this.serieId = serieId;
        this.serieNumero = numero;
    }

    void comprovante(UUID id, String tipo) {
        this.comprovanteId = id;
        this.comprovanteTipo = tipo;
    }

    /** A linha sem situação (anterior a esta frente) conta como paga quando a data não é futura, como as consultas. */
    SituacaoDeLancamento situacaoEm(LocalDate hoje) {
        if (situacao != null) {
            return situacao;
        }
        return data.isAfter(hoje) ? SituacaoDeLancamento.A_PAGAR : SituacaoDeLancamento.PAGO;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public LocalDate getData() { return data; }
    public String getDescricao() { return descricao; }
    public long getValorCentavos() { return valorCentavos; }
    public TipoDeLancamento getTipo() { return tipo; }
    public String getCategoria() { return categoria; }
    public LocalDate getVencimento() { return vencimento; }
    public UUID getCategoriaId() { return categoriaId; }
    public UUID getContaId() { return contaId; }
    public String getParaQuem() { return paraQuem; }
    public FormaDePagamento getForma() { return forma; }
    public String getObservacao() { return observacao; }
    public UUID getComprovanteId() { return comprovanteId; }
    public String getComprovanteTipo() { return comprovanteTipo; }
    public UUID getSerieId() { return serieId; }
    public Integer getSerieNumero() { return serieNumero; }
    public UUID getCriadoPor() { return criadoPor; }
    public Instant getCriadoEm() { return criadoEm; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "LancamentoFinanceiro[" + id + "]";
    }
}
