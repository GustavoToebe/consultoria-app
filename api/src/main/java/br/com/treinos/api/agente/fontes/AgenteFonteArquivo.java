package br.com.treinos.api.agente.fontes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Bytes temporários de imagem ou PDF escaneado (V362): saem ao terminar a leitura ou em 24 h. */
@Entity
@Table(name = "agente_fonte_arquivo")
public class AgenteFonteArquivo {

    @Id
    @Column(name = "fonte_id")
    UUID fonteId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    UUID consultoriaId;
    @Column(name = "tipo_de_midia")
    String tipoDeMidia;
    byte[] bytes;
    @Column(name = "criado_em")
    Instant criadoEm;

    protected AgenteFonteArquivo() {
    }

    AgenteFonteArquivo(UUID fonteId, String tipoDeMidia, byte[] bytes, Instant agora) {
        this.fonteId = fonteId;
        this.tipoDeMidia = tipoDeMidia;
        this.bytes = bytes;
        this.criadoEm = agora;
    }
}
