package br.com.treinos.api.ciclo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Um momento informado pela aluna (V541). O id nasce no aparelho; vale até o início do seguinte. Dado de saúde. */
@Entity
@Table(name = "ciclo_momento")
public class CicloMomento {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoDeMomento tipo;

    @Column(nullable = false)
    private LocalDate inicio;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm = Instant.now();

    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm = criadoEm;

    protected CicloMomento() { }

    public CicloMomento(UUID id, UUID alunoId, TipoDeMomento tipo, LocalDate inicio) {
        this.id = id;
        this.alunoId = alunoId;
        this.tipo = tipo;
        this.inicio = inicio;
    }

    public UUID getId() { return id; }
    public UUID getAlunoId() { return alunoId; }
    public TipoDeMomento getTipo() { return tipo; }
    public LocalDate getInicio() { return inicio; }

    public void alterar(TipoDeMomento tipo, LocalDate inicio) {
        this.tipo = tipo;
        this.inicio = inicio;
        this.alteradoEm = Instant.now();
    }
}
