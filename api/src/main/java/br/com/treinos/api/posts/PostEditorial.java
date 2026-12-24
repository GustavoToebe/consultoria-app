package br.com.treinos.api.posts;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** Rascunho de post da consultoria (V249). {@code documento} é o {@link DocumentoDoPost} já validado. Sem dado de aluno. */
@Entity
@Table(name = "post_editorial")
public class PostEditorial {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(nullable = false)
    private String titulo;

    private String objetivo;
    private String publico;
    private String legenda;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String documento;

    // A escrita com IA não é edição: não mexe na versão, senão o "Salvar" de quem pediu a escrita daria conflito.
    @OptimisticLock(excluded = true)
    @Column(name = "geracao_chave")
    private UUID geracaoChave;

    @OptimisticLock(excluded = true)
    @Column(name = "geracao_em")
    private Instant geracaoEm;

    @OptimisticLock(excluded = true)
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String geracao;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm = criadoEm;

    @Version
    private Long versao;

    protected PostEditorial() {
    }

    PostEditorial(ValidacaoDoPost.Valido v) {
        alterar(v);
    }

    void alterar(ValidacaoDoPost.Valido v) {
        this.titulo = v.titulo();
        this.objetivo = v.objetivo();
        this.publico = v.publico();
        this.legenda = v.legenda();
        this.documento = v.documentoJson();
        this.atualizadoEm = Instant.now();
    }

    void comecarGeracao(UUID chave) {
        this.geracaoChave = chave;
        this.geracaoEm = Instant.now();
        this.geracao = null;
    }

    void guardarGeracao(String resultado) {
        this.geracao = resultado;
    }

    void esquecerGeracao() {
        this.geracaoChave = null;
        this.geracaoEm = null;
        this.geracao = null;
    }

    public UUID getId() { return id; }
    public String getTitulo() { return titulo; }
    public String getObjetivo() { return objetivo; }
    public String getPublico() { return publico; }
    public String getLegenda() { return legenda; }
    public String getDocumento() { return documento; }
    public UUID getGeracaoChave() { return geracaoChave; }
    public Instant getGeracaoEm() { return geracaoEm; }
    public String getGeracao() { return geracao; }
    public Instant getAtualizadoEm() { return atualizadoEm; }
    public Long getVersao() { return versao; }
}
