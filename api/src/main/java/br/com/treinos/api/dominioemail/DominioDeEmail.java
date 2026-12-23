package br.com.treinos.api.dominioemail;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** O domínio de e-mail da consultoria (V310): uma linha por consultoria. {@code resendId} é o id dele no provedor. */
@Entity
@Table(name = "consultoria_dominio_email")
public class DominioDeEmail {

    public enum Situacao { PENDENTE, VERIFICADO, FALHOU }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false, updatable = false)
    private String dominio;
    @Column(nullable = false)
    private String endereco;
    @Column(name = "resend_id", nullable = false, updatable = false)
    private String resendId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao;
    /** JSON da lista de {@link ProvedorDeDominios.RegistroDns}. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String registros;
    @Column(name = "verificacao_pedida_em")
    private Instant verificacaoPedidaEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected DominioDeEmail() {
    }

    DominioDeEmail(String dominio, String endereco, String resendId, Situacao situacao, String registros, Instant agora) {
        this.dominio = dominio;
        this.endereco = endereco;
        this.resendId = resendId;
        this.situacao = situacao;
        this.registros = registros;
        this.criadoEm = agora;
        this.atualizadoEm = agora;
    }

    void trocarEndereco(String endereco, Instant agora) {
        this.endereco = endereco;
        this.atualizadoEm = agora;
    }

    /** O que o provedor respondeu a um "Verificar". */
    void conferido(Situacao situacao, String registros, Instant agora) {
        this.situacao = situacao;
        this.registros = registros;
        this.verificacaoPedidaEm = agora;
        this.atualizadoEm = agora;
    }

    public UUID getId() { return id; }
    public String getDominio() { return dominio; }
    public String getEndereco() { return endereco; }
    public String getResendId() { return resendId; }
    public Situacao getSituacao() { return situacao; }
    public String getRegistros() { return registros; }
    public Instant getVerificacaoPedidaEm() { return verificacaoPedidaEm; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "DominioDeEmail[" + id + "]";
    }
}
