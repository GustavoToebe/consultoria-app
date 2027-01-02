package br.com.treinos.api.conversas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** O que a fila precisa para mandar (ou mandar de novo) uma mensagem de modelo. As variáveis só existem cifradas. */
@Entity
@Table(name = "whatsapp_conversas_modelo")
public class ModeloEnviado {

    @Id
    @Column(name = "mensagem_id")
    private UUID mensagemId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false, updatable = false)
    private String nome;
    @Column(nullable = false, updatable = false)
    private String idioma;
    @Column(name = "variaveis_cifradas", nullable = false, updatable = false)
    private String variaveisCifradas;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected ModeloEnviado() {
    }

    ModeloEnviado(UUID mensagemId, String nome, String idioma, String variaveisCifradas) {
        this.mensagemId = mensagemId;
        this.nome = nome;
        this.idioma = idioma;
        this.variaveisCifradas = variaveisCifradas;
        this.criadoEm = Conversa.agora();
    }

    String getNome() { return nome; }
    String getIdioma() { return idioma; }
    String getVariaveisCifradas() { return variaveisCifradas; }

    @Override
    public String toString() {
        return "ModeloEnviado[" + mensagemId + "]";
    }
}
