package br.com.treinos.api.posts;

import br.com.treinos.api.posts.PostDtos.Situacao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.OptimisticLock;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Rascunho de post da consultoria (V249). {@code documento} é o {@link DocumentoDoPost} já validado. O único dado de aluno é o texto das páginas com {@code origens}. */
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

    /** Quem escreve leva no máximo isto; passado o prazo (e a folga), a tentativa morreu com o processo. */
    static final Duration PRAZO_DA_GERACAO = Duration.ofMinutes(4);

    // O andamento da geração e a revisão não são edição: não mexem na versão, senão o "Salvar" de quem pediu daria conflito.
    @OptimisticLock(excluded = true)
    @Column(name = "geracao_chave")
    private UUID geracaoChave;

    @OptimisticLock(excluded = true)
    @Column(name = "geracao_em")
    private Instant geracaoEm;

    @OptimisticLock(excluded = true)
    @Enumerated(EnumType.STRING)
    @Column(name = "geracao_situacao")
    private Situacao geracaoSituacao;

    @OptimisticLock(excluded = true)
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String geracao;

    @OptimisticLock(excluded = true)
    @Column(name = "escrito_por_ia", nullable = false)
    private boolean escritoPorIa;

    @OptimisticLock(excluded = true)
    @Column(name = "revisado_em")
    private Instant revisadoEm;

    @OptimisticLock(excluded = true)
    @Column(name = "revisado_por")
    private UUID revisadoPor;

    @OptimisticLock(excluded = true)
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "textos_da_ia", columnDefinition = "jsonb")
    private String textosDaIa;

    /** Os ids das fontes que foram ao provedor para escrever o texto; nunca o conteúdo delas. */
    @OptimisticLock(excluded = true)
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "fontes_usadas", columnDefinition = "jsonb")
    private String fontesUsadas;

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

    String getFontesUsadas() {
        return fontesUsadas;
    }

    void anotarFontes(String idsEmJson) {
        this.fontesUsadas = idsEmJson;
    }

    void alterar(ValidacaoDoPost.Valido v) {
        this.titulo = v.titulo();
        this.objetivo = v.objetivo();
        this.publico = v.publico();
        this.legenda = v.legenda();
        this.documento = v.documentoJson();
        this.atualizadoEm = Instant.now();
    }

    /** Tentativa começada antes disto e ainda sem terminar morreu. */
    static Instant limiteDeVida() {
        return Instant.now().minus(PRAZO_DA_GERACAO).minusSeconds(30);
    }

    /** Passou do prazo sem ninguém encerrar: processo caído ou thread atrasada. */
    boolean morta() {
        return geracaoSituacao == Situacao.GERANDO && geracaoEm.isBefore(limiteDeVida());
    }

    /** Como a geração está; a morta conta como falha. Nulo: nunca pediram. */
    Situacao situacao() {
        return morta() ? Situacao.FALHOU : geracaoSituacao;
    }

    /** Devolve a marca desta tentativa: só quem a tem escreve no post. Microssegundos, a precisão do banco. */
    Instant comecarGeracao(UUID chave, String estado) {
        this.geracaoChave = chave;
        this.geracaoEm = Instant.now().truncatedTo(ChronoUnit.MICROS);
        this.geracaoSituacao = Situacao.GERANDO;
        this.geracao = estado;
        return geracaoEm;
    }

    /** Viva e desta tentativa: só então ela escreve. */
    boolean daTentativa(Instant marca) {
        return situacao() == Situacao.GERANDO && marca.equals(geracaoEm);
    }

    /** Desta tentativa e ainda não encerrada, viva ou morta: é ela quem fecha. */
    boolean pendente(Instant marca) {
        return geracaoSituacao == Situacao.GERANDO && marca.equals(geracaoEm);
    }

    /** Como está no banco, sem trocar a geração morta por falha. */
    Situacao situacaoGravada() {
        return geracaoSituacao;
    }

    /** Retirada e anonimização: sai texto de aluno, sem ninguém ter editado o resto. */
    void semTextoDeAluno(String tituloSemEle, String legendaSemEle, String documentoJson) {
        this.titulo = tituloSemEle;
        this.legenda = legendaSemEle;
        this.documento = documentoJson;
        this.atualizadoEm = Instant.now();
    }

    void andamento(Situacao situacao, String estado) {
        this.geracaoSituacao = situacao;
        this.geracao = estado;
    }

    void esquecerGeracao() {
        this.geracaoChave = null;
        this.geracaoEm = null;
        this.geracaoSituacao = null;
        this.geracao = null;
    }

    /** O que a IA escreve desfaz a revisão. */
    void escreverPelaIa(String documentoJson, String legendaNova, String textos) {
        this.documento = documentoJson;
        this.legenda = legendaNova;
        this.textosDaIa = textos;
        this.escritoPorIa = true;
        this.revisadoEm = null;
        this.revisadoPor = null;
        this.atualizadoEm = Instant.now();
    }

    /** A geração não deu certo: volta o que o post tinha, inclusive a revisão. */
    void restaurar(String documentoJson, EstadoDaGeracao.Anterior a) {
        this.documento = documentoJson;
        this.legenda = a.legenda();
        this.textosDaIa = a.textosDaIa();
        this.escritoPorIa = a.escritoPorIa();
        this.revisadoEm = a.revisadoEm();
        this.revisadoPor = a.revisadoPor();
        this.atualizadoEm = Instant.now();
    }

    void revisar(UUID por) {
        this.revisadoEm = Instant.now();
        this.revisadoPor = por;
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
    public boolean isEscritoPorIa() { return escritoPorIa; }
    public Instant getRevisadoEm() { return revisadoEm; }
    public UUID getRevisadoPor() { return revisadoPor; }
    public String getTextosDaIa() { return textosDaIa; }
    public Instant getAtualizadoEm() { return atualizadoEm; }
    public Long getVersao() { return versao; }
}
