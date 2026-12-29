package br.com.treinos.api.pagamentos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.TenantId;

import java.time.LocalDate;
import java.util.UUID;

/** Um registro com as duas pontas; não é receita nem despesa. A descrição é texto do treinador: nunca em log. */
@Entity
@Table(name = "transferencia_financeira")
public class TransferenciaFinanceira {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "origem_id", nullable = false)
    private UUID origemId;
    @Column(name = "destino_id", nullable = false)
    private UUID destinoId;
    @Column(name = "valor_centavos", nullable = false)
    private long valorCentavos;
    @Column(nullable = false)
    private LocalDate data;
    private String descricao;
    @Column(name = "pedido_id", nullable = false, updatable = false)
    private UUID pedidoId;
    @Column(name = "criado_por", updatable = false)
    private UUID criadoPor;
    @Version
    private Long versao;

    protected TransferenciaFinanceira() {
    }

    TransferenciaFinanceira(UUID pedidoId, UUID criadoPor) {
        this.pedidoId = pedidoId;
        this.criadoPor = criadoPor;
    }

    void preencher(UUID origemId, UUID destinoId, long valorCentavos, LocalDate data, String descricao) {
        this.origemId = origemId;
        this.destinoId = destinoId;
        this.valorCentavos = valorCentavos;
        this.data = data;
        this.descricao = descricao;
    }

    public UUID getId() { return id; }
    public UUID getOrigemId() { return origemId; }
    public UUID getDestinoId() { return destinoId; }
    public long getValorCentavos() { return valorCentavos; }
    public LocalDate getData() { return data; }
    public String getDescricao() { return descricao; }
    public Long getVersao() { return versao; }

    @Override
    public String toString() {
        return "TransferenciaFinanceira[" + id + "]";
    }
}
