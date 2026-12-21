package br.com.treinos.api.agua;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.util.UUID;

/** Recipientes e meta própria do aluno. Só leitura pelo JPA (a gravação é do {@link AguaDoDiaUpsert}); sem linha = padrão de fábrica. */
@Entity
@Immutable
@Table(name = "preferencia_de_agua")
public class PreferenciaDeAgua {

    @Id
    @Column(name = "aluno_id")
    private UUID alunoId;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private String recipientes;

    @Column(name = "meta_ml")
    private Integer metaMl;

    protected PreferenciaDeAgua() {
    }

    public UUID getAlunoId() { return alunoId; }
    public String getRecipientes() { return recipientes; }
    public Integer getMetaMl() { return metaMl; }

    @Override
    public String toString() {
        return "PreferenciaDeAgua[***]";
    }
}
