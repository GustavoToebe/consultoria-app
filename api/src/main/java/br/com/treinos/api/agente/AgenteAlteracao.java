package br.com.treinos.api.agente;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * O que o assistente mudou no RASCUNHO de um plano numa mensagem (um plano por linha): o rascunho de antes (para o Desfazer) e a
 * versão do plano logo depois. {@code snapshot_antes} e {@code descricoes} têm dado do aluno: nunca em log nem em auditoria.
 */
@Entity
@Table(name = "agente_alteracao")
public class AgenteAlteracao {

    public static final String TREINO = "TREINO";
    public static final String DIETA = "DIETA";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "mensagem_id", nullable = false, updatable = false)
    private UUID mensagemId;
    @Column(nullable = false, updatable = false, length = 10)
    private String tipo;
    @Column(name = "plano_id", nullable = false, updatable = false)
    private UUID planoId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "titulo_antes", nullable = false, updatable = false)
    private String tituloAntes;
    @Column(name = "inicio_antes", updatable = false)
    private LocalDate inicioAntes;
    @Column(name = "fim_antes", updatable = false)
    private LocalDate fimAntes;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot_antes", nullable = false, updatable = false, columnDefinition = "jsonb")
    private String snapshotAntes;
    @Column(name = "versao_depois", nullable = false)
    private long versaoDepois;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String descricoes = "[]";
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String campos = "[]";
    @Column(name = "desfeito_em")
    private Instant desfeitoEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected AgenteAlteracao() {
    }

    AgenteAlteracao(UUID mensagemId, String tipo, UUID planoId, UUID alunoId, String tituloAntes, LocalDate inicioAntes,
                    LocalDate fimAntes, String snapshotAntes, long versaoDepois, Instant agora) {
        this.mensagemId = mensagemId;
        this.tipo = tipo;
        this.planoId = planoId;
        this.alunoId = alunoId;
        this.tituloAntes = tituloAntes;
        this.inicioAntes = inicioAntes;
        this.fimAntes = fimAntes;
        this.snapshotAntes = snapshotAntes;
        this.versaoDepois = versaoDepois;
        this.criadoEm = agora;
    }

    void registrar(long versaoDepois, String descricoes, String campos) {
        this.versaoDepois = versaoDepois;
        this.descricoes = descricoes;
        this.campos = campos;
    }

    void desfazer(Instant agora) {
        this.desfeitoEm = agora;
    }

    public UUID getId() {
        return id;
    }

    public UUID getMensagemId() {
        return mensagemId;
    }

    public String getTipo() {
        return tipo;
    }

    public UUID getPlanoId() {
        return planoId;
    }

    public UUID getAlunoId() {
        return alunoId;
    }

    public String getTituloAntes() {
        return tituloAntes;
    }

    public LocalDate getInicioAntes() {
        return inicioAntes;
    }

    public LocalDate getFimAntes() {
        return fimAntes;
    }

    public String getSnapshotAntes() {
        return snapshotAntes;
    }

    public long getVersaoDepois() {
        return versaoDepois;
    }

    public String getDescricoes() {
        return descricoes;
    }

    public String getCampos() {
        return campos;
    }

    public Instant getDesfeitoEm() {
        return desfeitoEm;
    }
}
