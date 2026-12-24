package br.com.treinos.api.avaliacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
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
 * Avaliação física do aluno numa data: só perímetros e uma observação. Dado sensível (LGPD): nunca em log,
 * auditoria com valor ou mensagem de erro; nenhum {@code toString} com as medidas.
 */
@Entity
@Table(name = "avaliacao_fisica")
public class AvaliacaoFisica {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(nullable = false)
    private LocalDate data;

    @Embedded
    private Medidas medidas;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 3)
    private Unidade unidade = Unidade.CM;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 12)
    private Origem origem = Origem.PROFISSIONAL;

    @Column(name = "responsavel_id")
    private UUID responsavelId;

    private String observacao;

    @Version
    private Long versao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    @Column(name = "criado_por", nullable = false, updatable = false)
    private UUID criadoPor;

    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm;

    @Column(name = "alterado_por", nullable = false)
    private UUID alteradoPor;

    protected AvaliacaoFisica() {
    }

    AvaliacaoFisica(UUID alunoId, Origem origem, UUID criadoPor) {
        this.alunoId = alunoId;
        this.origem = origem;
        this.criadoPor = criadoPor;
        // Preenchido aqui (e não só pelo default do banco) para a resposta do POST já levar a data de criação.
        this.criadoEm = Instant.now();
    }

    /** Valores já conferidos por {@link ValidacaoDaAvaliacao}. */
    void preencher(LocalDate data, Medidas medidas, Unidade unidade, UUID responsavelId, String observacao, UUID usuarioId) {
        this.data = data;
        this.medidas = medidas;
        this.unidade = unidade;
        this.responsavelId = responsavelId;
        this.observacao = observacao;
        this.alteradoPor = usuarioId;
        this.alteradoEm = Instant.now();
    }

    /** Sem nenhuma medida (avaliação só de fotos) o Hibernate devolve nulo. */
    Medidas medidas() {
        return medidas == null ? Medidas.VAZIAS : medidas;
    }

    public Unidade getUnidade() {
        return unidade;
    }

    public Origem getOrigem() {
        return origem;
    }

    public UUID getResponsavelId() {
        return responsavelId;
    }

    public UUID getId() {
        return id;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public LocalDate getData() {
        return data;
    }

    public String getObservacao() {
        return observacao;
    }

    public Long getVersao() {
        return versao;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Instant getAlteradoEm() {
        return alteradoEm;
    }
}
