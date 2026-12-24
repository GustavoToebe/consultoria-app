package br.com.treinos.api.profissionais;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Foto do perfil profissional (1:1, V290): JPEG já regravado sem metadados. Os bytes nunca vão a log nem a {@code toString}. */
@Entity
@Table(name = "perfil_profissional_foto")
public class PerfilProfissionalFoto {

    @Id
    @Column(name = "perfil_id", nullable = false, updatable = false)
    private UUID perfilId;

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

    protected PerfilProfissionalFoto() {
    }

    PerfilProfissionalFoto(UUID perfilId) {
        this.perfilId = perfilId;
    }

    void trocar(byte[] jpeg, Instant agora) {
        this.jpeg = jpeg.clone();
        this.tamanho = jpeg.length;
        this.atualizadaEm = agora;
    }

    Instant getAtualizadaEm() { return atualizadaEm; }
    byte[] getJpeg() { return jpeg.clone(); }

    @Override
    public String toString() {
        return "PerfilProfissionalFoto[" + perfilId + "]";
    }
}
