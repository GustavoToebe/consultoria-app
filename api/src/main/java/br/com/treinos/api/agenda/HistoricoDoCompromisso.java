package br.com.treinos.api.agenda;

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

/**
 * Um fato do histórico de um compromisso (V200): criado, remarcado (com o início anterior), realizado ou falta (com o aluno),
 * cancelado ou reativado, e quem fez. Só o tipo fixo, nunca observação, local nem texto livre. Gravado por {@link AgendaService}
 * na mesma transação da mudança e nunca alterado depois; some com o compromisso (CASCADE) e, nas linhas com aluno, com ele
 * ({@link AgendaService#apagarDoAluno}). {@code usuarioId} nulo = membro que saiu ou o sistema.
 */
@Entity
@Table(name = "compromisso_historico")
public class HistoricoDoCompromisso {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "compromisso_id", nullable = false, updatable = false)
    private UUID compromissoId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private TipoDoHistorico tipo;

    @Column(name = "usuario_id", updatable = false)
    private UUID usuarioId;

    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;

    @Column(name = "de_inicio", updatable = false)
    private Instant deInicio;

    @Column(nullable = false, updatable = false)
    private Instant em = Instant.now();

    /** Gerada pelo banco: desempata linhas do mesmo instante na leitura. */
    @Column(insertable = false, updatable = false)
    private Long ordem;

    protected HistoricoDoCompromisso() {
    }

    HistoricoDoCompromisso(UUID compromissoId, TipoDoHistorico tipo, UUID usuarioId, UUID alunoId, Instant deInicio) {
        this.compromissoId = compromissoId;
        this.tipo = tipo;
        this.usuarioId = usuarioId;
        this.alunoId = alunoId;
        this.deInicio = deInicio;
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getCompromissoId() { return compromissoId; }
    public TipoDoHistorico getTipo() { return tipo; }
    public UUID getUsuarioId() { return usuarioId; }
    public UUID getAlunoId() { return alunoId; }
    public Instant getDeInicio() { return deInicio; }
    public Instant getEm() { return em; }
}
