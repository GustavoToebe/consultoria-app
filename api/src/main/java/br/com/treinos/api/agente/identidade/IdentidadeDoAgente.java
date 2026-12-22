package br.com.treinos.api.agente.identidade;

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

/** Nome, estilo de avatar, tom e avatar próprio do assistente da consultoria (uma linha; sem linha valem os padrões de fábrica). */
@Entity
@Table(name = "agente_configuracao")
public class IdentidadeDoAgente {

    public static final String NOME_PADRAO = "Over";
    public static final String ESTILO_PADRAO = "ORBE";
    public static final String TOM_PADRAO = "DIRETO";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false, length = 30)
    private String nome = NOME_PADRAO;
    @Column(name = "estilo_avatar", nullable = false, length = 24)
    private String estiloAvatar = ESTILO_PADRAO;
    @Column(nullable = false, length = 12)
    private String tom = TOM_PADRAO;
    @Column(name = "avatar_tipo", length = 10)
    private String avatarTipo;
    @Column(name = "avatar_bytes")
    private byte[] avatarBytes;
    @Column(name = "atualizado_em", nullable = false)
    private Instant atualizadoEm;
    @Version
    private Long versao;

    protected IdentidadeDoAgente() {
    }

    IdentidadeDoAgente(Instant agora) {
        this.atualizadoEm = agora;
    }

    void definir(String nome, String estiloAvatar, String tom, Instant agora) {
        if (nome != null) this.nome = nome;
        if (estiloAvatar != null) this.estiloAvatar = estiloAvatar;
        if (tom != null) this.tom = tom;
        this.atualizadoEm = agora;
    }

    void avatar(String tipo, byte[] bytes, Instant agora) {
        this.avatarTipo = tipo;
        this.avatarBytes = bytes;
        this.atualizadoEm = agora;
    }

    public String getNome() {
        return nome;
    }

    public String getEstiloAvatar() {
        return estiloAvatar;
    }

    public String getTom() {
        return tom;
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
