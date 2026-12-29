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
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * O modelo de um lançamento que se repete (só saída) e até onde já foi criado. A data da ocorrência {@code n} é sempre contada
 * da âncora (nunca encadeada), então o dia 31 volta ao 31 nos meses que o têm, como nas mensalidades.
 */
@Entity
@Table(name = "serie_de_lancamento")
public class SerieDeLancamento {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Repeticao repeticao;
    @Column(updatable = false)
    private Integer parcelas;
    @Column(nullable = false)
    private LocalDate ancora;
    @Column(name = "numero_da_ancora", nullable = false)
    private int numeroDaAncora;
    @Column(name = "ultimo_numero", nullable = false)
    private int ultimoNumero;
    @Column(name = "encerrada_em")
    private Instant encerradaEm;
    @Column(nullable = false)
    private String descricao;
    @Column(name = "valor_centavos", nullable = false)
    private long valorCentavos;
    @Column(name = "categoria_id")
    private UUID categoriaId;
    private String categoria;
    @Column(name = "conta_id")
    private UUID contaId;
    @Column(name = "para_quem")
    private String paraQuem;
    @Enumerated(EnumType.STRING)
    private FormaDePagamento forma;
    private String observacao;
    @Column(name = "criado_por", updatable = false)
    private UUID criadoPor;
    @Version
    private Long versao;

    protected SerieDeLancamento() {
    }

    SerieDeLancamento(Repeticao repeticao, Integer parcelas, LocalDate inicio, UUID criadoPor) {
        this.repeticao = repeticao;
        this.parcelas = parcelas;
        this.ancora = inicio;
        this.numeroDaAncora = 1;
        this.ultimoNumero = 1;
        this.criadoPor = criadoPor;
    }

    /** O que as próximas ocorrências copiam: o mesmo conteúdo do lançamento de onde veio. */
    void modelo(LancamentoFinanceiro.Conteudo c) {
        this.descricao = c.descricao();
        this.valorCentavos = c.valorCentavos();
        this.categoriaId = c.categoriaId();
        this.categoria = c.categoria();
        this.contaId = c.contaId();
        this.paraQuem = c.paraQuem();
        this.forma = c.forma();
        this.observacao = c.observacao();
    }

    LancamentoFinanceiro.Conteudo conteudo() {
        return new LancamentoFinanceiro.Conteudo(TipoDeLancamento.SAIDA, descricao, valorCentavos, categoriaId, categoria,
                contaId, paraQuem, forma, observacao);
    }

    LocalDate data(int numero) {
        long passo = repeticao == Repeticao.ANUAL ? 12 : 1;
        return ancora.plusMonths((numero - numeroDaAncora) * passo);
    }

    /** O treinador mudou o vencimento de "esta e as próximas": a grade passa a contar daqui. */
    void reancorar(LocalDate data, int numero) {
        this.ancora = data;
        this.numeroDaAncora = numero;
    }

    /** Há ocorrência seguinte a criar em algum momento. */
    boolean continua() {
        return encerradaEm == null && (parcelas == null || ultimoNumero < parcelas);
    }

    int avancar() {
        return ++ultimoNumero;
    }

    void encerrar() {
        if (encerradaEm == null) {
            encerradaEm = Instant.now();
        }
    }

    public UUID getId() { return id; }
    public Repeticao getRepeticao() { return repeticao; }
    public Integer getParcelas() { return parcelas; }
    public int getUltimoNumero() { return ultimoNumero; }
    public UUID getCriadoPor() { return criadoPor; }

    @Override
    public String toString() {
        return "SerieDeLancamento[" + id + "]";
    }
}
