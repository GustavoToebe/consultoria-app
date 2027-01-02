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

/** O treinador publicou mantendo um exercício ou movimento com alerta (V682). Sai junto com o cuidado (cascade do banco). */
@Entity
@Table(name = "cuidado_mantido")
public class CuidadoMantido {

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

    @Column(name = "item_id", nullable = false, updatable = false)
    private UUID itemId;

    @Column(name = "item_nome", nullable = false, updatable = false)
    private String itemNome;

    @Column(name = "autor_id", nullable = false, updatable = false)
    private UUID autorId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected CuidadoMantido() {
    }

    CuidadoMantido(UUID cuidadoId, int cuidadoRevisao, UUID planoId, UUID itemId, String itemNome, UUID autorId) {
        this.cuidadoId = cuidadoId;
        this.cuidadoRevisao = cuidadoRevisao;
        this.planoId = planoId;
        this.itemId = itemId;
        this.itemNome = itemNome;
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

    public UUID getItemId() {
        return itemId;
    }

    public String getItemNome() {
        return itemNome;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }
}
