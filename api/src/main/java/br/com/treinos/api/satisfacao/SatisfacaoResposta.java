package br.com.treinos.api.satisfacao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** A resposta do aluno a um convite (V190). {@code motivo} e {@code relato} são texto livre sensível: fora de log, auditoria, erro e {@code toString}. */
@Entity
@Table(name = "satisfacao_resposta")
public class SatisfacaoResposta {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "convite_id", nullable = false, updatable = false)
    private UUID conviteId;
    @Column(name = "nota_geral", nullable = false, updatable = false)
    private int notaGeral;
    @Column(length = 1000)
    private String motivo;
    @Column(name = "autoriza_contato", nullable = false)
    private boolean autorizaContato;
    @Column(name = "teve_problema", nullable = false, updatable = false)
    private boolean teveProblema;
    @Column(name = "relato_problema", length = 1000)
    private String relatoProblema;
    @Column(nullable = false, updatable = false)
    private boolean atencao;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected SatisfacaoResposta() {
    }

    SatisfacaoResposta(UUID alunoId, UUID conviteId, int notaGeral, String motivo, boolean autorizaContato, boolean teveProblema,
                       String relatoProblema, boolean atencao, Instant agora) {
        this.alunoId = alunoId;
        this.conviteId = conviteId;
        this.notaGeral = notaGeral;
        this.motivo = motivo;
        this.autorizaContato = autorizaContato;
        this.teveProblema = teveProblema;
        this.relatoProblema = relatoProblema;
        this.atencao = atencao;
        this.criadoEm = agora;
    }

    public UUID getId() { return id; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getConviteId() { return conviteId; }
    public int getNotaGeral() { return notaGeral; }
    public String getMotivo() { return motivo; }
    public boolean isAutorizaContato() { return autorizaContato; }
    public boolean isTeveProblema() { return teveProblema; }
    public String getRelatoProblema() { return relatoProblema; }
    public boolean isAtencao() { return atencao; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "SatisfacaoResposta[" + id + "]";
    }
}
