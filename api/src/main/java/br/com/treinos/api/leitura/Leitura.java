package br.com.treinos.api.leitura;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Uma leitura em andamento ou pronta (V228). A ENTRADA (arquivo ou texto) nunca é gravada: vive na memória da tarefa. O
 * {@code resultado} é a proposta (dado de dieta ou de saúde): sai quando é usada, cancelada ou vence em 24 h. Nunca em log.
 */
@Entity
@Table(name = "leitura")
public class Leitura {

    static final Duration VALIDADE = Duration.ofHours(24);

    public enum Estado {
        NA_FILA, LENDO, PRONTA, FALHOU
    }

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(name = "aluno_id", updatable = false)
    private UUID alunoId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private Alvo alvo;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Estado estado;
    @Column(nullable = false)
    private String etapa;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String resultado;
    @Column(name = "erro_codigo")
    private String erroCodigo;
    @Column(name = "erro_mensagem")
    private String erroMensagem;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;
    @Column(name = "expira_em", nullable = false)
    private Instant expiraEm;

    protected Leitura() {
    }

    Leitura(UUID usuarioId, UUID alunoId, Alvo alvo, Instant agora) {
        this.id = UUID.randomUUID();
        this.usuarioId = usuarioId;
        this.alunoId = alunoId;
        this.alvo = alvo;
        this.estado = Estado.NA_FILA;
        this.etapa = "FILA";
        this.criadaEm = agora;
        this.expiraEm = agora.plus(VALIDADE);
    }

    void etapa(String nova) {
        this.estado = Estado.LENDO;
        this.etapa = nova;
    }

    void pronta(String json) {
        this.estado = Estado.PRONTA;
        this.etapa = "PRONTA";
        this.resultado = json;
    }

    void falhou(String codigo, String mensagem) {
        this.estado = Estado.FALHOU;
        this.etapa = "FALHOU";
        this.erroCodigo = codigo;
        this.erroMensagem = mensagem;
    }

    boolean emAndamento() {
        return estado == Estado.NA_FILA || estado == Estado.LENDO;
    }

    public UUID getId() { return id; }
    public UUID getUsuarioId() { return usuarioId; }
    public UUID getAlunoId() { return alunoId; }
    public Alvo getAlvo() { return alvo; }
    public Estado getEstado() { return estado; }
    public String getEtapa() { return etapa; }
    public String getResultado() { return resultado; }
    public String getErroCodigo() { return erroCodigo; }
    public String getErroMensagem() { return erroMensagem; }
    public Instant getCriadaEm() { return criadaEm; }
    public Instant getExpiraEm() { return expiraEm; }

    @Override
    public String toString() {
        return "Leitura[" + id + ", " + alvo + ", " + estado + "]";
    }
}
