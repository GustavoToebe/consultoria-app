package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.fotos.VistaDaFoto;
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
import java.util.List;
import java.util.UUID;

/**
 * Nova coleta pedida ao aluno: o que foi pedido, o que ele informou e a revisão da equipe. Nada aqui entra no histórico de
 * avaliações antes de INCORPORADA. Dado sensível (LGPD): nunca em log nem em {@code toString}; do código do convite, só o hash.
 */
@Entity
@Table(name = "avaliacao_coleta")
public class ColetaDeAvaliacao {

    public enum Situacao { PEDIDA, ENVIADA, INCORPORADA, RECUSADA, CANCELADA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Situacao situacao = Situacao.PEDIDA;
    @Column(nullable = false, updatable = false)
    private String medidas;
    @Column(nullable = false, updatable = false)
    private String vistas;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 3)
    private Unidade unidade;
    @Column(updatable = false)
    private String instrucoes;
    @Column(name = "video_url", updatable = false)
    private String videoUrl;
    @Column(name = "disponivel_em", nullable = false, updatable = false)
    private LocalDate disponivelEm;
    @Column(name = "anamnese_id", updatable = false)
    private UUID anamneseId;
    private LocalDate data;
    @Embedded
    private Medidas valores;
    private String observacao;
    @Column(name = "codigo_hash")
    private String codigoHash;
    @Column(name = "codigo_expira_em")
    private Instant codigoExpiraEm;
    @Column(nullable = false)
    private int tentativas;
    @Column(name = "avaliacao_id")
    private UUID avaliacaoId;
    @Version
    private Long versao;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "criado_por", nullable = false, updatable = false)
    private UUID criadoPor;
    @Column(name = "enviado_em")
    private Instant enviadoEm;
    @Column(name = "resolvido_em")
    private Instant resolvidoEm;
    @Column(name = "resolvido_por")
    private UUID resolvidoPor;

    protected ColetaDeAvaliacao() {
    }

    ColetaDeAvaliacao(UUID alunoId, Blocos.Validos b, LocalDate disponivelEm, UUID anamneseId, UUID criadoPor) {
        this.alunoId = alunoId;
        this.medidas = Blocos.juntar(b.medidas());
        this.vistas = Blocos.juntar(b.vistas().stream().map(Enum::name).toList());
        this.unidade = b.unidade();
        this.instrucoes = b.instrucoes();
        this.videoUrl = b.videoUrl();
        this.disponivelEm = disponivelEm;
        this.anamneseId = anamneseId;
        this.criadoPor = criadoPor;
        this.criadoEm = Instant.now();
    }

    /** Convite externo novo (o anterior deixa de valer). */
    void convidar(String hash, Instant expiraEm) {
        this.codigoHash = hash;
        this.codigoExpiraEm = expiraEm;
        this.tentativas = 0;
    }

    /** Confirmação errada: no limite, o convite morre. */
    void errarConfirmacao(int limite) {
        if (++tentativas >= limite) {
            encerrarConvite();
        }
    }

    private void encerrarConvite() {
        this.codigoHash = null;
        this.codigoExpiraEm = null;
    }

    void responder(LocalDate data, Medidas valores, String observacao) {
        this.data = data;
        this.valores = valores;
        this.observacao = observacao;
        this.situacao = Situacao.ENVIADA;
        this.enviadoEm = Instant.now();
        encerrarConvite();
    }

    /** Fim da coleta; recusada ou cancelada perde o que o aluno informou. */
    void resolver(Situacao fim, UUID avaliacaoId, UUID usuarioId) {
        this.situacao = fim;
        this.avaliacaoId = avaliacaoId;
        this.resolvidoEm = Instant.now();
        this.resolvidoPor = usuarioId;
        encerrarConvite();
        if (fim != Situacao.INCORPORADA) {
            this.data = null;
            this.valores = null;
            this.observacao = null;
        }
    }

    /** A avaliação incorporada foi excluída: o que o aluno informou sai também. */
    void esquecer() {
        this.avaliacaoId = null;
        this.data = null;
        this.valores = null;
        this.observacao = null;
    }

    Medidas valores() { return valores == null ? Medidas.VAZIAS : valores; }
    public List<String> medidas() { return Blocos.separar(medidas); }
    public List<VistaDaFoto> vistas() { return Blocos.separar(vistas).stream().map(VistaDaFoto::valueOf).toList(); }
    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public Situacao getSituacao() { return situacao; }
    public Unidade getUnidade() { return unidade; }
    public String getInstrucoes() { return instrucoes; }
    public String getVideoUrl() { return videoUrl; }
    public LocalDate getDisponivelEm() { return disponivelEm; }
    public UUID getAnamneseId() { return anamneseId; }
    public LocalDate getData() { return data; }
    public String getObservacao() { return observacao; }
    public Instant getCodigoExpiraEm() { return codigoExpiraEm; }
    public UUID getAvaliacaoId() { return avaliacaoId; }
    public Long getVersao() { return versao; }
    public Instant getCriadoEm() { return criadoEm; }
    public Instant getEnviadoEm() { return enviadoEm; }

    @Override
    public String toString() {
        return "ColetaDeAvaliacao[" + id + "]";
    }
}
