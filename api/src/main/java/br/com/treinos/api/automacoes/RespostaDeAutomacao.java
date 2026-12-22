package br.com.treinos.api.automacoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/** Uma resposta na conversa de uma entrega (V230). Texto livre, pode trazer dado de saúde: nunca em log. */
@Entity
@Table(name = "automacao_resposta")
public class RespostaDeAutomacao {

    @Id
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "entrega_id", nullable = false, updatable = false)
    private UUID entregaId;
    @Column(name = "do_aluno", nullable = false, updatable = false)
    private boolean doAluno;
    @Column(name = "autor_id", nullable = false, updatable = false)
    private UUID autorId;
    @Column(nullable = false, updatable = false)
    private String texto;
    @Column(name = "criada_em", nullable = false, updatable = false)
    private Instant criadaEm;

    protected RespostaDeAutomacao() {
    }

    public UUID getId() { return id; }
    public UUID getEntregaId() { return entregaId; }
    public boolean isDoAluno() { return doAluno; }
    public String getTexto() { return texto; }
    public Instant getCriadaEm() { return criadaEm; }

    @Override
    public String toString() {
        return "RespostaDeAutomacao[id=" + id + "]";
    }
}
