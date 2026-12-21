package br.com.treinos.api.marcacaodieta;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.util.UUID;

/**
 * As refeições que o aluno marcou num dia (dado de dieta). Só leitura pelo JPA: a gravação é o upsert idempotente do
 * {@link MarcacaoDaDietaUpsert} (SQL nativo, com a consultoria e o aluno sempre explícitos). A coluna legada `marcados` (por item, V163) não é mapeada. Os jsonb ficam como texto e o
 * serviço os lê; nada disso vai a log.
 */
@Entity
@Immutable
@Table(name = "marcacao_da_dieta")
public class MarcacaoDaDieta {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false)
    private UUID alunoId;

    @Column(nullable = false)
    private LocalDate data;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "refeicoes_marcadas", columnDefinition = "jsonb", nullable = false)
    private String refeicoesMarcadas;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private String refeicoes;

    protected MarcacaoDaDieta() {
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public LocalDate getData() { return data; }
    public String getRefeicoesMarcadas() { return refeicoesMarcadas; }
    public String getRefeicoes() { return refeicoes; }

    @Override
    public String toString() {
        return "MarcacaoDaDieta[***]";
    }
}
