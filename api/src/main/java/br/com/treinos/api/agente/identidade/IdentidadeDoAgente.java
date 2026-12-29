package br.com.treinos.api.agente.identidade;

import br.com.treinos.api.agente.ForcaDoOver;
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
 * Estilo de avatar, tom e avatar próprio do assistente da consultoria (uma linha; sem linha valem os padrões de fábrica). A coluna
 * {@code nome} continua no banco com o que cada consultoria escreveu, sem uso: o assistente se chama {@link #NOME} para todas.
 */
@Entity
@Table(name = "agente_configuracao")
public class IdentidadeDoAgente {

    public static final String NOME = "Over";
    public static final String ESTILO_PADRAO = "ORBE";
    public static final String TOM_PADRAO = "DIRETO";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "estilo_avatar", nullable = false, length = 24)
    private String estiloAvatar = ESTILO_PADRAO;
    @Column(nullable = false, length = 12)
    private String tom = TOM_PADRAO;
    /** O padrão da consultoria; a conversa e o post podem trocar. */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private ForcaDoOver forca = ForcaDoOver.EQUILIBRADO;
    @Column(name = "avatar_tipo", length = 10)
    private String avatarTipo;
    @Column(name = "avatar_bytes")
    private byte[] avatarBytes;
    @Column(name = "sugestoes_ativas", nullable = false)
    private boolean sugestoesAtivas = true;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected IdentidadeDoAgente() {
    }

    IdentidadeDoAgente(Instant agora) {
        this.atualizadoEm = agora;
    }

    void definir(String estiloAvatar, String tom, Instant agora) {
        if (estiloAvatar != null) this.estiloAvatar = estiloAvatar;
        if (tom != null) this.tom = tom;
        this.atualizadoEm = agora;
    }

    void forca(ForcaDoOver forca, Instant agora) {
        if (forca != null) this.forca = forca;
        this.atualizadoEm = agora;
    }

    void avatar(String tipo, byte[] bytes, Instant agora) {
        this.avatarTipo = tipo;
        this.avatarBytes = bytes;
        this.atualizadoEm = agora;
    }

    void sugerir(boolean ativas, Instant agora) {
        this.sugestoesAtivas = ativas;
        this.atualizadoEm = agora;
    }

    public boolean isSugestoesAtivas() {
        return sugestoesAtivas;
    }

    public String getEstiloAvatar() {
        return estiloAvatar;
    }

    public String getTom() {
        return tom;
    }

    public ForcaDoOver getForca() {
        return forca;
    }

    public String getAvatarTipo() {
        return avatarTipo;
    }

    public byte[] getAvatarBytes() {
        return avatarBytes;
    }

    public Long getVersao() {
        return versao;
    }
}
