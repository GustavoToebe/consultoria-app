package br.com.treinos.api.conversas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** O {@code state} do cadastro pela Meta: uso único, do mesmo usuário e consultoria. Só o hash é gravado. */
@Entity
@Table(name = "whatsapp_conversas_cadastro")
public class CadastroNaMeta {

    @Id
    @Column(name = "state_hash")
    private String stateHash;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "usuario_id", nullable = false, updatable = false)
    private UUID usuarioId;
    @Column(name = "expira_em", nullable = false, updatable = false)
    private Instant expiraEm;
    @Column(name = "usado_em")
    private Instant usadoEm;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected CadastroNaMeta() {
    }

    CadastroNaMeta(String stateHash, UUID usuarioId, Instant criadoEm, Instant expiraEm) {
        this.stateHash = stateHash;
        this.usuarioId = usuarioId;
        this.criadoEm = criadoEm;
        this.expiraEm = expiraEm;
    }

    @Override
    public String toString() {
        return "CadastroNaMeta[...]";
    }
}
