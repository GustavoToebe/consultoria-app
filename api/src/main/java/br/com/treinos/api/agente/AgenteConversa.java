package br.com.treinos.api.agente;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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

    /** Fixado na criação: GERAL, ou de um aluno só ({@code alunoContextoId}). */
    public enum Tipo { GERAL, ALUNO }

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
    /** Nulo só nas conversas anteriores à V237. */
    @Enumerated(EnumType.STRING)
    @Column(updatable = false, length = 6)
    private Tipo tipo;
    /** A força escolhida nesta conversa; nula = a da consultoria. */
    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private ForcaDoOver forca;
    /** Trava do turno. O {@code save} da entidade não a escreve: só {@code pegarTurno} e {@code soltarTurno} do repositório. */
    @Column(name = "turno_ate", insertable = false, updatable = false)
    private Instant turnoAte;
    /** O pedido que a pessoa mandou parar. Como o turno, o {@code save} da entidade não a escreve. */
    @Column(name = "parar_pedido_id", insertable = false, updatable = false)
    private UUID pararPedidoId;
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
        this.tipo = alunoContextoId == null ? Tipo.GERAL : Tipo.ALUNO;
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

    /**
     * Uma conversa ALUNO com {@code alunoContextoId} nulo perdeu o aluno (apagado do banco): não vira GERAL. A anterior à V237
     * é deduzida do aluno.
     */
    public Tipo getTipo() {
        return tipo != null ? tipo : alunoContextoId == null ? Tipo.GERAL : Tipo.ALUNO;
    }

    public ForcaDoOver getForca() {
        return forca;
    }

    void escolher(ForcaDoOver forca) {
        this.forca = forca;
    }

    public Instant getCriadoEm() {
        return criadoEm;
    }

    public Instant getAtualizadoEm() {
        return atualizadoEm;
    }

    /** O aluno de uma conversa com tipo é fixo: o pedido só muda o das anteriores à V237. */
    void tocar(UUID alunoContextoId, Instant agora) {
        if (tipo == null && alunoContextoId != null) this.alunoContextoId = alunoContextoId;
        this.atualizadoEm = agora;
    }
}
