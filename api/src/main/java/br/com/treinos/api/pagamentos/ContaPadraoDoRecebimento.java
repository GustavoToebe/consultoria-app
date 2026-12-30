package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/** A conta padrão de uma forma de recebimento; lida só na baixa. */
@Entity
@Table(name = "conta_padrao_do_recebimento")
public class ContaPadraoDoRecebimento {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, updatable = false)
    private OrigemDoRecebimento origem;
    @Column(name = "conta_id", nullable = false)
    private UUID contaId;

    protected ContaPadraoDoRecebimento() {
    }

    ContaPadraoDoRecebimento(OrigemDoRecebimento origem) {
        this.origem = origem;
    }

    void usar(UUID contaId) {
        this.contaId = contaId;
    }

    public OrigemDoRecebimento getOrigem() { return origem; }
    public UUID getContaId() { return contaId; }
}
