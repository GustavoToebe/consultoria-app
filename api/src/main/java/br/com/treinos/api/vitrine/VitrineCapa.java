package br.com.treinos.api.vitrine;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Capa da página da consultoria (V621), uma por consultoria e opcional: sem ela a página usa a cor da marca. */
@Entity
@Table(name = "vitrine_capa")
public class VitrineCapa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false)
    private byte[] jpeg;

    @Column(nullable = false)
    private int tamanho;

    @Column(name = "atualizada_em", nullable = false)
    private Instant atualizadaEm;

    protected VitrineCapa() {
    }

    static VitrineCapa nova() {
        return new VitrineCapa();
    }

    void trocar(byte[] jpeg, Instant agora) {
        this.jpeg = jpeg.clone();
        this.tamanho = jpeg.length;
        this.atualizadaEm = agora;
    }

    byte[] getJpeg() { return jpeg.clone(); }

    @Override
    public String toString() {
        return "VitrineCapa[" + id + "]";
    }
}
