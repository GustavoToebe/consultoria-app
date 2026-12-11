package br.com.treinos.api.novidades;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;

/** Novidade do painel que o usuário já viu (V150): chave {@code (usuario_id, novidade_id)}; o conteúdo fica no app. */
@Entity
@Table(name = "novidade_vista")
@IdClass(NovidadeVista.Chave.class)
public class NovidadeVista {

    /** Chave composta; os nomes são os dos campos {@code @Id}. */
    public record Chave(UUID usuarioId, String novidadeId) implements Serializable {
    }

    @Id
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Id
    @Column(name = "novidade_id", nullable = false, updatable = false)
    private String novidadeId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "vista_em", nullable = false, updatable = false)
    private Instant vistaEm;

    protected NovidadeVista() {
    }

    NovidadeVista(UUID usuarioId, String novidadeId, Instant agora) {
        this.usuarioId = usuarioId;
        this.novidadeId = novidadeId;
        this.vistaEm = agora;
    }
}
