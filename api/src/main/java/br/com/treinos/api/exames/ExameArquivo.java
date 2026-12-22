package br.com.treinos.api.exames;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Um arquivo do laudo (V185): PDF ou foto JPEG no bucket, na chave com o id DESTA linha. O nome que a pessoa deu ao arquivo não é
 * guardado (pode trazer o nome dela). Nunca em log, auditoria nem erro.
 */
@Entity
@Table(name = "exame_arquivo")
public class ExameArquivo {

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "exame_id", nullable = false, updatable = false)
    private UUID exameId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(nullable = false, updatable = false)
    private String tipo;
    @Column(nullable = false, updatable = false)
    private int tamanho;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected ExameArquivo() {
    }

    ExameArquivo(UUID id, UUID exameId, UUID alunoId, String tipo, int tamanho, Instant agora) {
        this.id = id;
        this.exameId = exameId;
        this.alunoId = alunoId;
        this.tipo = tipo;
        this.tamanho = tamanho;
        this.criadoEm = agora;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getExameId() { return exameId; }
    public UUID getAlunoId() { return alunoId; }
    public String getTipo() { return tipo; }
    public int getTamanho() { return tamanho; }
    public Instant getCriadoEm() { return criadoEm; }

    @Override
    public String toString() {
        return "ExameArquivo[" + id + "]";
    }
}
