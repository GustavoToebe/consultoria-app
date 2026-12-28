package br.com.treinos.api.inscricoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma versão da oferta de um link de inscrição (V248). Nunca muda: salvar grava a versão seguinte, e a inscrição aponta a
 * que a pessoa viu. {@code modeloConteudo} é a cópia do modelo de treino aprovada pelo treinador; editar o modelo depois
 * não muda a oferta nem o plano já entregue.
 */
@Entity
@Table(name = "oferta_inscricao")
class OfertaDeInscricao {

    /** O que o treinador define; o resto (consultoria, versão, autor, hora) é do servidor. */
    record Dados(boolean ativa, UUID planoComercialId, String categoria, String descricao, Integer diasDeTeste,
                 UUID modeloReceitaId, String modeloNome, String modeloConteudo, boolean publicarModelo,
                 UUID anamneseQuestionarioId, LocalDate validaAte, Integer limiteEntradas) {
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "questionario_id", nullable = false)
    private UUID questionarioId;

    @Column(nullable = false)
    private int versao;

    @Column(nullable = false)
    private boolean ativa;

    @Column(name = "plano_comercial_id")
    private UUID planoComercialId;

    private String categoria;

    private String descricao;

    @Column(name = "dias_de_teste")
    private Integer diasDeTeste;

    @Column(name = "modelo_receita_id")
    private UUID modeloReceitaId;

    @Column(name = "modelo_nome")
    private String modeloNome;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "modelo_conteudo")
    private String modeloConteudo;

    @Column(name = "publicar_modelo", nullable = false)
    private boolean publicarModelo;

    @Column(name = "anamnese_questionario_id")
    private UUID anamneseQuestionarioId;

    @Column(name = "valida_ate")
    private LocalDate validaAte;

    @Column(name = "limite_entradas")
    private Integer limiteEntradas;

    @Column(name = "criada_por", nullable = false)
    private UUID criadaPor;

    @Column(name = "criada_em", nullable = false)
    private Instant criadaEm = Instant.now();

    protected OfertaDeInscricao() {
    }

    OfertaDeInscricao(UUID questionarioId, int versao, UUID criadaPor, Dados d) {
        this.questionarioId = questionarioId;
        this.versao = versao;
        this.criadaPor = criadaPor;
        this.ativa = d.ativa();
        this.planoComercialId = d.planoComercialId();
        this.categoria = d.categoria();
        this.descricao = d.descricao();
        this.diasDeTeste = d.diasDeTeste();
        this.modeloReceitaId = d.modeloReceitaId();
        this.modeloNome = d.modeloNome();
        this.modeloConteudo = d.modeloConteudo();
        this.publicarModelo = d.publicarModelo();
        this.anamneseQuestionarioId = d.anamneseQuestionarioId();
        this.validaAte = d.validaAte();
        this.limiteEntradas = d.limiteEntradas();
    }

    UUID getId() { return id; }
    int getVersao() { return versao; }
    boolean isAtiva() { return ativa; }
    UUID getPlanoComercialId() { return planoComercialId; }
    String getCategoria() { return categoria; }
    String getDescricao() { return descricao; }
    Integer getDiasDeTeste() { return diasDeTeste; }
    UUID getModeloReceitaId() { return modeloReceitaId; }
    String getModeloNome() { return modeloNome; }
    String getModeloConteudo() { return modeloConteudo; }
    boolean isPublicarModelo() { return publicarModelo; }
    UUID getAnamneseQuestionarioId() { return anamneseQuestionarioId; }
    LocalDate getValidaAte() { return validaAte; }
    Integer getLimiteEntradas() { return limiteEntradas; }
}
