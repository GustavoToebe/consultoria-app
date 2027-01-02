package br.com.treinos.api.conversas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Conversa sem cadastro que o dono escondeu: fica fora de {@link ConversaRepository#VISIVEL} (lista, contador, push e 404). */
@Entity
@Table(name = "whatsapp_conversa_escondida")
public class ConversaEscondida {

    @Id
    @Column(name = "conversa_id")
    private UUID conversaId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;

    protected ConversaEscondida() {
    }

    ConversaEscondida(UUID conversaId) {
        this.conversaId = conversaId;
        this.criadoEm = Conversa.agora();
    }
}
