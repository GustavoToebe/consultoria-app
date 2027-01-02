package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Situacao;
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

/**
 * O número de WhatsApp com que a consultoria conversa (um por consultoria, separado do dos avisos). A linha sobrevive à
 * desconexão, sem o token. {@code usuarioId} é o dono: quem conectou. O token nunca volta em resposta, log ou auditoria.
 */
@Entity
@Table(name = "whatsapp_conversas_conexao")
public class ConexaoDeConversas {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "usuario_id", nullable = false)
    private UUID usuarioId;
    @Column(name = "phone_number_id", nullable = false)
    private String phoneNumberId;
    @Column(name = "waba_id", nullable = false)
    private String wabaId;
    @Column(name = "numero_exibicao")
    private String numeroExibicao;
    @Column(name = "token_cifrado")
    private String tokenCifrado;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Situacao situacao;
    private String motivo;
    @Column(name = "conectada_em", nullable = false)
    private Instant conectadaEm;
    @Column(name = "desconectada_em")
    private Instant desconectadaEm;
    /** Mensagem de antes disto não é aceita. Fica ao renovar o token do mesmo número ainda conectado. */
    @Column(name = "recebe_desde", nullable = false)
    private Instant recebeDesde;
    /** Hora, segundo a Meta, do último evento da conta aplicado: o que chegar atrasado é ignorado. */
    @Column(name = "meta_evento_em")
    private Instant metaEventoEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected ConexaoDeConversas() {
    }

    static ConexaoDeConversas nova(Instant agora) {
        ConexaoDeConversas c = new ConexaoDeConversas();
        c.criadoEm = agora;
        return c;
    }

    void conectar(UUID dono, String phoneNumberId, String wabaId, String numeroExibicao, String tokenCifrado, Instant agora) {
        if (!temToken() || !phoneNumberId.equals(this.phoneNumberId)) {
            this.recebeDesde = agora;
        }
        this.usuarioId = dono;
        this.phoneNumberId = phoneNumberId;
        this.wabaId = wabaId;
        this.numeroExibicao = numeroExibicao;
        this.tokenCifrado = tokenCifrado;
        this.situacao = Situacao.CONECTADA;
        this.motivo = null;
        this.conectadaEm = agora;
        this.desconectadaEm = null;
        this.metaEventoEm = null;
        this.atualizadoEm = agora;
    }

    /** Apaga o token: nada mais é recebido nem enviado. */
    void desconectar(String motivo, Instant agora) {
        this.tokenCifrado = null;
        this.situacao = Situacao.DESCONECTADA;
        this.motivo = motivo;
        this.desconectadaEm = agora;
        this.atualizadoEm = agora;
    }

    boolean temToken() { return tokenCifrado != null; }
    UUID getUsuarioId() { return usuarioId; }
    String getPhoneNumberId() { return phoneNumberId; }
    String getWabaId() { return wabaId; }
    String getTokenCifrado() { return tokenCifrado; }
    Instant getRecebeDesde() { return recebeDesde; }

    public UUID getId() { return id; }
    public Situacao getSituacao() { return situacao; }
    public String getMotivo() { return motivo; }
    public String getNumeroExibicao() { return numeroExibicao; }
    public Instant getConectadaEm() { return conectadaEm; }
    public Instant getDesconectadaEm() { return desconectadaEm; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "ConexaoDeConversas[" + id + "]";
    }
}
