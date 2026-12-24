package br.com.treinos.api.comunidade;

import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Tentativa de um campeonato de marca (V240), com vídeo (dado sensível, LGPD). O id nasce no aparelho (reenviar não duplica); o nome
 * do objeto no bucket ({@code videoId}) nasce no servidor, nunca do cliente. O valor enviado nunca é reescrito: a correção do
 * treinador fica nas colunas validadas. Nada daqui vai a log, auditoria, erro nem {@code toString}.
 */
@Entity
@Table(name = "campeonato_tentativa")
public class CampeonatoTentativa {

    public enum Situacao { ENVIANDO, AGUARDANDO, VALIDADA, RECUSADA }

    public enum Motivo { AMPLITUDE_INCOMPLETA, CARGA_NAO_APARECE, VIDEO_CORTADO, TEVE_AJUDA, EXERCICIO_DIFERENTE }

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "desafio_id", nullable = false, updatable = false)
    private UUID desafioId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Column(name = "carga_kg", nullable = false)
    private BigDecimal cargaKg;

    @Column(nullable = false)
    private int repeticoes;

    @Column(name = "video_id")
    private UUID videoId;

    @Column(nullable = false)
    private int tamanho;

    @Column(name = "content_type", nullable = false, length = 30)
    private String contentType;

    @Column(name = "duracao_segundos", nullable = false)
    private int duracaoSegundos;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Situacao situacao = Situacao.ENVIANDO;

    /** Quando saiu a última URL de envio: o abandono e a remoção do vídeo contam daqui. */
    @Column(name = "criada_em", nullable = false)
    private Instant criadaEm;

    @Column(name = "enviada_em")
    private Instant enviadaEm;

    @Column(name = "decidida_em")
    private Instant decididaEm;

    @Column(name = "decidida_por")
    private UUID decididaPor;

    @Column(name = "carga_validada_kg")
    private BigDecimal cargaValidadaKg;

    @Column(name = "repeticoes_validadas")
    private Integer repeticoesValidadas;

    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private Motivo motivo;

    @Column(length = 300)
    private String observacao;

    protected CampeonatoTentativa() {}

    CampeonatoTentativa(UUID id, UUID desafioId, UUID alunoId) {
        this.id = id;
        this.desafioId = desafioId;
        this.alunoId = alunoId;
        this.videoId = UUID.randomUUID();
    }

    /** O que o aparelho declarou agora; só enquanto o vídeo ainda sobe. */
    void declarar(BigDecimal cargaKg, int repeticoes, PedidoDeVideo video) {
        this.cargaKg = cargaKg;
        this.repeticoes = repeticoes;
        this.tamanho = video.tamanho().intValue();
        this.contentType = video.contentType();
        this.duracaoSegundos = video.duracaoSegundos();
        this.criadaEm = Instant.now();
    }

    void enviar(Instant chegada) {
        this.situacao = Situacao.AGUARDANDO;
        this.enviadaEm = chegada;
    }

    void validar(UUID usuarioId, BigDecimal carga, int reps) {
        this.situacao = Situacao.VALIDADA;
        this.cargaValidadaKg = carga;
        this.repeticoesValidadas = reps;
        decidir(usuarioId);
    }

    /** O vídeo recusado sai do armazenamento: quem chama enfileira o objeto antes. */
    void recusar(UUID usuarioId, Motivo motivo, String observacao) {
        this.situacao = Situacao.RECUSADA;
        this.motivo = motivo;
        this.observacao = observacao;
        this.videoId = null;
        decidir(usuarioId);
    }

    private void decidir(UUID usuarioId) {
        this.decididaEm = Instant.now();
        this.decididaPor = usuarioId;
    }

    boolean decidida() {
        return situacao == Situacao.VALIDADA || situacao == Situacao.RECUSADA;
    }

    RegrasDoCampeonato.Marca marca() {
        return new RegrasDoCampeonato.Marca(id, cargaValidadaKg, repeticoesValidadas);
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getDesafioId() { return desafioId; }
    public UUID getAlunoId() { return alunoId; }
    public BigDecimal getCargaKg() { return cargaKg; }
    public int getRepeticoes() { return repeticoes; }
    public UUID getVideoId() { return videoId; }
    public int getTamanho() { return tamanho; }
    public Situacao getSituacao() { return situacao; }
    public Instant getCriadaEm() { return criadaEm; }
    public Instant getEnviadaEm() { return enviadaEm; }
    public Instant getDecididaEm() { return decididaEm; }
    public BigDecimal getCargaValidadaKg() { return cargaValidadaKg; }
    public Integer getRepeticoesValidadas() { return repeticoesValidadas; }
    public Motivo getMotivo() { return motivo; }
    public String getObservacao() { return observacao; }

    @Override
    public String toString() {
        return "CampeonatoTentativa[" + id + "]";
    }
}
