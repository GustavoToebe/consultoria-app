package br.com.treinos.api.academia;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** A academia de um aluno (V609): uma linha por aluno. Some com ele (cascade) e na anonimização. */
@Entity
@Table(name = "academia_do_aluno")
public class AcademiaDoAluno {

    @Id
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private int versao;
    /** {@code AcademiaDtos.Cadastro} em JSON. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String cadastro;
    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm;

    protected AcademiaDoAluno() {
    }

    AcademiaDoAluno(UUID alunoId) {
        this.alunoId = alunoId;
    }

    void gravar(String novoCadastro) {
        cadastro = novoCadastro;
        versao++;
        alteradoEm = Instant.now();
    }

    int getVersao() { return versao; }
    String getCadastro() { return cadastro; }
}
