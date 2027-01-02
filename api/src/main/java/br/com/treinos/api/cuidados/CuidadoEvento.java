package br.com.treinos.api.cuidados;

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
import java.time.LocalDate;
import java.util.UUID;

/** O que aconteceu com um cuidado, sem o conteúdo. Sai junto com ele (cascade do banco). */
@Entity
@Table(name = "cuidado_evento")
public class CuidadoEvento {

    /** Confirmar, descartar, dor relatada e correção pedida são da entrega A2 (já no CHECK do banco). */
    public enum Tipo { INFORMADO, EDITADO, CONFIRMADO, DESCARTADO, RESOLVIDO, DOR_RELATADA, CORRECAO_PEDIDA }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "cuidado_id", nullable = false, updatable = false)
    private UUID cuidadoId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Tipo tipo;

    @Column(name = "autor_id", nullable = false, updatable = false)
    private UUID autorId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    /** Motivo do descarte (interno) ou o que o aluno pediu para corrigir. */
    @Column(updatable = false)
    private String texto;

    @Column(name = "exercicio_id", updatable = false)
    private UUID exercicioId;

    @Column(updatable = false)
    private Integer intensidade;

    /** O dia do aparelho, no relato de dor: o envio pode chegar depois. */
    @Column(updatable = false)
    private LocalDate em;

    @Column(name = "id_no_aparelho", updatable = false)
    private UUID pedidoId;

    protected CuidadoEvento() {
    }

    public CuidadoEvento(UUID cuidadoId, Tipo tipo, UUID autorId) {
        this.cuidadoId = cuidadoId;
        this.tipo = tipo;
        this.autorId = autorId;
        this.criadoEm = Instant.now();
    }

    public CuidadoEvento(UUID cuidadoId, Tipo tipo, UUID autorId, String texto) {
        this(cuidadoId, tipo, autorId);
        this.texto = texto;
    }

    static CuidadoEvento dor(UUID cuidadoId, UUID autorId, int intensidade, LocalDate em, UUID exercicioId, UUID pedidoId) {
        CuidadoEvento e = new CuidadoEvento(cuidadoId, Tipo.DOR_RELATADA, autorId);
        e.intensidade = intensidade;
        e.em = em;
        e.exercicioId = exercicioId;
        e.pedidoId = pedidoId;
        return e;
    }

    public String getTexto() {
        return texto;
    }

    public UUID getExercicioId() {
        return exercicioId;
    }

    public Integer getIntensidade() {
        return intensidade;
    }

    public LocalDate getEm() {
        return em;
    }

    public UUID getCuidadoId() {
        return cuidadoId;
    }

    public Tipo getTipo() {
        return tipo;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
