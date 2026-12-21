package br.com.treinos.api.biblioteca;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.util.UUID;

/** Catálogo público de alimentos: só leitura, sem {@code @TenantId}. Cada item grava a fonte dos valores. */
@Entity
@Table(name = "catalogo_alimento")
public class CatalogoAlimento {

    @Id
    private UUID id;

    @Column(nullable = false)
    private String nome;

    @Column(name = "base_quantidade", nullable = false)
    private BigDecimal baseQuantidade;

    @Column(name = "base_unidade", nullable = false)
    private String baseUnidade;

    /** Nula quando a fonte não traz energia ({@code NA} da TACO, o sal; V161). Ausente não vira zero. */
    @Column(nullable = true)
    private BigDecimal kcal;

    /** Nulo quando a fonte só publicou a caloria (Batel Grill). Ausente não vira zero. */
    @Column(nullable = true)
    private BigDecimal proteina;

    @Column(nullable = true)
    private BigDecimal carboidrato;

    @Column(nullable = true)
    private BigDecimal gordura;

    /** Fibra (g por base): nula quando a fonte não analisou ou não traz. Ausente não vira zero. */
    @Column(nullable = true)
    private BigDecimal fibra;

    /** Sódio (mg por base, V161): nulo = sem dado; {@code Tr} = 0 com {@code sodio} em {@code tracos}. */
    @Column(nullable = true)
    private BigDecimal sodio;

    @Column(name = "gramas_por_unidade")
    private BigDecimal gramasPorUnidade;

    @Column(nullable = false, length = 400)
    private String fonte;

    private String grupo;

    @Column(name = "codigo_fonte")
    private String codigoFonte;

    /** Nutrientes que a fonte marca como traço ({@code Tr}), gravados como 0: ex. {@code gordura,carboidrato}. */
    private String tracos;

    /** Medidas caseiras da curadoria (V155), JSON {@code [{"nome":"colher de sopa","quantidade":25}]} na unidade da base; nulo = nenhuma. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "medidas_caseiras", columnDefinition = "jsonb", insertable = false, updatable = false)
    private String medidasCaseiras;

    @Column(name = "nome_busca", nullable = false)
    private String nomeBusca;

    /** Fator de correção estimado (V060). */
    @Column(name = "fator_correcao")
    private BigDecimal fatorCorrecao;

    /** Fator de cocção estimado (V060). Junto com {@code fatorCorrecao}, vem do perfil nativo, não de planilha externa. */
    @Column(name = "fator_coccao")
    private BigDecimal fatorCoccao;

    protected CatalogoAlimento() {
    }

    public UUID getId() {
        return id;
    }

    public String getNome() {
        return nome;
    }

    public BigDecimal getBaseQuantidade() {
        return baseQuantidade;
    }

    public String getBaseUnidade() {
        return baseUnidade;
    }

    public BigDecimal getKcal() {
        return kcal;
    }

    public BigDecimal getProteina() {
        return proteina;
    }

    public BigDecimal getCarboidrato() {
        return carboidrato;
    }

    public BigDecimal getGordura() {
        return gordura;
    }

    public BigDecimal getFibra() {
        return fibra;
    }

    public BigDecimal getSodio() {
        return sodio;
    }

    public BigDecimal getGramasPorUnidade() {
        return gramasPorUnidade;
    }

    public String getFonte() {
        return fonte;
    }

    public String getGrupo() {
        return grupo;
    }

    public String getCodigoFonte() {
        return codigoFonte;
    }

    public String getTracos() {
        return tracos;
    }

    public String getNomeBusca() {
        return nomeBusca;
    }

    public BigDecimal getFatorCorrecao() {
        return fatorCorrecao;
    }

    public BigDecimal getFatorCoccao() {
        return fatorCoccao;
    }

    public String getMedidasCaseiras() {
        return medidasCaseiras;
    }
}
