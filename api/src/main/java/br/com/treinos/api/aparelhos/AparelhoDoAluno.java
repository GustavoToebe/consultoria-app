package br.com.treinos.api.aparelhos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;

/**
 * Cadastro de um aparelho do aluno (V237): o id é o do celular que o criou e a {@code versao} sobe a cada mudança aceita.
 * Some com o aluno (cascade) e na anonimização.
 */
@Entity
@Table(name = "aparelho_do_aluno")
@IdClass(AparelhoDoAluno.Chave.class)
public class AparelhoDoAluno {

    /** Chave composta; os nomes são os dos campos {@code @Id} (a consultoria entra pelo {@code @TenantId}). */
    public record Chave(UUID alunoId, String id) implements Serializable {
    }

    @Id
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Id
    @Column(nullable = false, updatable = false, length = 64)
    private String id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(nullable = false)
    private int versao;
    /** {@code AparelhoDtos.CadastroDoAparelho} em JSON. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String cadastro;
    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm;

    protected AparelhoDoAluno() {
    }

    AparelhoDoAluno(UUID alunoId, String id) {
        this.alunoId = alunoId;
        this.id = id;
    }

    void gravar(String novoCadastro) {
        cadastro = novoCadastro;
        versao++;
        alteradoEm = Instant.now();
    }

    String getId() { return id; }
    int getVersao() { return versao; }
    String getCadastro() { return cadastro; }
}
