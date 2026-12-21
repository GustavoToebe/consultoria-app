package br.com.treinos.api.notificacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * Um aviso do sino (V173) de um usuário, só dele. A linha nasce por {@link NotificacaoRepositorio#registrar} (SQL idempotente pela
 * chave de origem); aqui só se lê e se marca como lida. O texto é fixo e genérico, sem dado pessoal.
 */
@Entity
@Table(name = "notificacao")
public class Notificacao {

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(nullable = false, updatable = false)
    private String tipo;
    @Column(nullable = false, updatable = false)
    private String titulo;
    @Column(nullable = false, updatable = false)
    private String texto;
    @Column(updatable = false)
    private String destino;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;
    @Column(name = "lida_em")
    private Instant lidaEm;

    protected Notificacao() {
    }

    public UUID getId() {
        return id;
    }

    public String getTipo() {
        return tipo;
    }

    public String getTitulo() {
        return titulo;
    }

    public String getTexto() {
        return texto;
    }

    public String getDestino() {
        return destino;
    }

    public Instant getCriadaEm() {
        return criadaEm;
    }

    public Instant getLidaEm() {
        return lidaEm;
    }
}
