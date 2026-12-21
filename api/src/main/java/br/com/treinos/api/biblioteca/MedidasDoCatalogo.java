package br.com.treinos.api.biblioteca;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

/** A lista de medidas escolhida pela consultoria para um alimento da TACO. */
@Entity
@Table(name = "catalogo_alimento_medidas")
class MedidasDoCatalogo {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "catalogo_alimento_id", nullable = false, updatable = false)
    private UUID catalogoAlimentoId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "medidas_caseiras", nullable = false, columnDefinition = "jsonb")
    private String medidasCaseiras;

    @Column(nullable = false)
    private UUID versao;

    protected MedidasDoCatalogo() {
    }

    MedidasDoCatalogo(UUID catalogoAlimentoId) {
        this.catalogoAlimentoId = catalogoAlimentoId;
    }

    void substituir(String medidasCaseiras) {
        this.medidasCaseiras = medidasCaseiras;
        this.versao = UUID.randomUUID();
    }

    UUID getCatalogoAlimentoId() { return catalogoAlimentoId; }
    String getMedidasCaseiras() { return medidasCaseiras; }
    UUID getVersao() { return versao; }
}
