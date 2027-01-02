package br.com.treinos.api.cuidados;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** O treinador publicou mantendo um alimento com alerta (V650). Sai junto com o cuidado (cascade do banco). */
@Entity
@Table(name = "cuidado_dispensa")
public class CuidadoDispensa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "cuidado_id", nullable = false, updatable = false)
    private UUID cuidadoId;

    @Column(name = "cuidado_revisao", nullable = false, updatable = false)
    private int cuidadoRevisao;

    @Column(name = "plano_id", nullable = false, updatable = false)
    private UUID planoId;

    @Column(name = "alimento_id", nullable = false, updatable = false)
    private UUID alimentoId;

    @Column(name = "autor_id", nullable = false, updatable = false)
    private UUID autorId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected CuidadoDispensa() {
    }

    CuidadoDispensa(UUID cuidadoId, int cuidadoRevisao, UUID planoId, UUID alimentoId, UUID autorId) {
        this.cuidadoId = cuidadoId;
        this.cuidadoRevisao = cuidadoRevisao;
        this.planoId = planoId;
        this.alimentoId = alimentoId;
        this.autorId = autorId;
        this.criadoEm = Instant.now();
    }

    public UUID getCuidadoId() {
        return cuidadoId;
    }

    public int getCuidadoRevisao() {
        return cuidadoRevisao;
    }

    public UUID getPlanoId() {
        return planoId;
    }

    public UUID getAlimentoId() {
        return alimentoId;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
