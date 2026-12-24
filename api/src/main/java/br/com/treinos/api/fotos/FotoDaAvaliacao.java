package br.com.treinos.api.fotos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Foto de uma vista da avaliação física ou da coleta que o aluno está respondendo (dado sensível, LGPD; V246). Ao incorporar a
 * coleta, a mesma linha passa a apontar a avaliação. O arquivo fica no bucket privado ({@link ChaveDeFoto}); nunca em log.
 */
@Entity
@Table(name = "avaliacao_foto")
public class FotoDaAvaliacao {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "coleta_id", updatable = false)
    private UUID coletaId;
    @Column(name = "avaliacao_id")
    private UUID avaliacaoId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false, length = 20)
    private VistaDaFoto vista;
    @Column(nullable = false, updatable = false)
    private int tamanho;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    protected FotoDaAvaliacao() {
    }

    FotoDaAvaliacao(UUID alunoId, UUID coletaId, UUID avaliacaoId, VistaDaFoto vista, int tamanho) {
        this.alunoId = alunoId;
        this.coletaId = coletaId;
        this.avaliacaoId = avaliacaoId;
        this.vista = vista;
        this.tamanho = tamanho;
        this.criadaEm = Instant.now();
    }

    void incorporar(UUID avaliacao) {
        this.avaliacaoId = avaliacao;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getColetaId() { return coletaId; }
    public UUID getAvaliacaoId() { return avaliacaoId; }
    public VistaDaFoto getVista() { return vista; }
    public Instant getCriadaEm() { return criadaEm; }

    @Override
    public String toString() {
        return "FotoDaAvaliacao[" + id + "]";
    }
}
