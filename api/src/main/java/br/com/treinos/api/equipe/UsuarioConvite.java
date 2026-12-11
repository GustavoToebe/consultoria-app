package br.com.treinos.api.equipe;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="usuario_convite")
public class UsuarioConvite {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @TenantId @Column(name="consultoria_id",nullable=false,updatable=false) private UUID consultoriaId;
    private String email;
    private String nome;
    @Column(name="perfil_id") private UUID perfilId;
    @JdbcTypeCode(SqlTypes.CHAR) @Column(name="codigo_hash",length=64) private String codigoHash;
    @Column(name="expira_em") private Instant expiraEm;
    @Column(name="usado_em") private Instant usadoEm;
    @Column(name="criado_por") private UUID criadoPor;
    @Column(name="criado_em",insertable=false,updatable=false) private Instant criadoEm;
    /** Código de 6 dígitos do aceite (V148): só o hash, salgado com o id do convite ({@code ConviteEquipePublicoService}). */
    @JdbcTypeCode(SqlTypes.CHAR) @Column(name="codigo_aceite_hash",length=64) private String codigoAceiteHash;
    @Column(name="codigo_aceite_expira_em") private Instant codigoAceiteExpiraEm;
    @Column(name="codigo_aceite_tentativas") private int codigoAceiteTentativas;
    @Column(name="codigo_aceite_enviado_em") private Instant codigoAceiteEnviadoEm;
    protected UsuarioConvite() { }
    public UsuarioConvite(String nome,String email,UUID perfilId,String hash,Instant expiraEm,UUID criadoPor) {
        this.nome=nome;this.email=email;this.perfilId=perfilId;this.codigoHash=hash;this.expiraEm=expiraEm;this.criadoPor=criadoPor;
    }
    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getNome() { return nome; }
    public UUID getPerfilId() { return perfilId; }
    public Instant getExpiraEm() { return expiraEm; }
    public Instant getUsadoEm() { return usadoEm; }
    /** Convite do sistema (a Central, {@code criado_por} nulo): o aceite não pede o código do e-mail. */
    public boolean doSistema() { return criadoPor==null; }
    public Instant getCodigoAceiteEnviadoEm() { return codigoAceiteEnviadoEm; }
    /** Código novo: o anterior deixa de valer e as tentativas voltam a zero. */
    public void novoCodigoDeAceite(String hash,Instant expiraEm,Instant agora) {
        codigoAceiteHash=hash;codigoAceiteExpiraEm=expiraEm;codigoAceiteTentativas=0;codigoAceiteEnviadoEm=agora;
    }
    /** Há código vivo (não vencido, com tentativas sobrando). */
    public boolean temCodigoDeAceite(Instant agora,int maximoDeTentativas) {
        return codigoAceiteHash!=null && codigoAceiteExpiraEm!=null && codigoAceiteExpiraEm.isAfter(agora) && codigoAceiteTentativas<maximoDeTentativas;
    }
    public String getCodigoAceiteHash() { return codigoAceiteHash==null?null:codigoAceiteHash.strip(); }
    /** Soma um erro; no último o código sai (quem errou tanto pede outro). */
    public void errouCodigoDeAceite(int maximoDeTentativas) {
        codigoAceiteTentativas++;
        if(codigoAceiteTentativas>=maximoDeTentativas) apagarCodigoDeAceite();
    }
    public void apagarCodigoDeAceite() { codigoAceiteHash=null;codigoAceiteExpiraEm=null; }
    /** Aceito: uso único do convite e do código. */
    public void consumir() { usadoEm=Instant.now();apagarCodigoDeAceite(); }
}
