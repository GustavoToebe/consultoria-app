package br.com.treinos.api.agente;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Conversa com o assistente: só quem a abriu a lê (as outras pessoas da equipe recebem 404). */
@Entity
@Table(name = "agente_conversa")
public class AgenteConversa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(name = "aluno_contexto_id")
    private UUID alunoContextoId;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected AgenteConversa() {
    }

    AgenteConversa(UUID usuarioId, UUID alunoContextoId, Instant agora) {
        this.usuarioId = usuarioId;
        this.alunoContextoId = alunoContextoId;
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    public UUID getId() {
        return id;
    }

    public UUID getUsuarioId() {
        return usuarioId;
    }

    public UUID getAlunoContextoId() {
        return alunoContextoId;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Instant getAtualizadoEm() {
        return atualizadoEm;
    }

    void tocar(UUID alunoContextoId, Instant agora) {
        if (alunoContextoId != null) this.alunoContextoId = alunoContextoId;
        this.atualizadoEm = agora;
    }
}
