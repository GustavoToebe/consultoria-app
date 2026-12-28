package br.com.treinos.api.posts;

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

/** Imagem de fundo de um post (V250): JPEG já regravado sem metadados. Os bytes nunca vão a log nem a {@code toString}. */
@Entity
@Table(name = "post_editorial_imagem")
public class PostImagem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "post_id", nullable = false, updatable = false)
    private UUID postId;

    @Basic(fetch = FetchType.LAZY)
    @Column(nullable = false, updatable = false)
    private byte[] jpeg;

    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm = Instant.now();

    protected PostImagem() {
    }

    PostImagem(UUID postId, byte[] jpeg) {
        this.postId = postId;
        this.jpeg = jpeg.clone();
    }

    public UUID getId() { return id; }
    byte[] getJpeg() { return jpeg.clone(); }

    @Override
    public String toString() {
        return "PostImagem[" + id + "]";
    }
}
