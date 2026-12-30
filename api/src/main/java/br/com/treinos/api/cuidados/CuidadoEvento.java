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

    protected CuidadoEvento() {
    }

    public CuidadoEvento(UUID cuidadoId, Tipo tipo, UUID autorId) {
        this.cuidadoId = cuidadoId;
        this.tipo = tipo;
        this.autorId = autorId;
        this.criadoEm = Instant.now();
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
