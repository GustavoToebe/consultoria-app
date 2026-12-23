package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Emblema;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Emblema ganho: não é retirado. {@code tipo} é o nome em {@link Emblema}; o texto vem de lá. */
@Entity
@Table(name = "conquista_aluno")
public class ConquistaAluno {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false)
    private UUID alunoId;

    @Column(nullable = false, length = 60)
    private String tipo;

    @Column(name = "conquistada_em", nullable = false, updatable = false)
    private Instant conquistadaEm;

    @Column(name = "visto_em")
    private Instant vistoEm;

    protected ConquistaAluno() {
    }

    ConquistaAluno(UUID alunoId, Emblema emblema, Instant conquistadaEm, Instant vistoEm) {
        this.alunoId = alunoId;
        this.tipo = emblema.name();
        this.conquistadaEm = conquistadaEm;
        this.vistoEm = vistoEm;
    }

    void ver(Instant quando) { this.vistoEm = quando; }

    public UUID getId() { return id; }
    public String getTipo() { return tipo; }
    public Instant getConquistadaEm() { return conquistadaEm; }
    public Instant getVistoEm() { return vistoEm; }
}
