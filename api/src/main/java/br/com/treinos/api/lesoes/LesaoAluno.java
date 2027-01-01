package br.com.treinos.api.lesoes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.util.UUID;

/**
 * O cadastro antigo de lesões, parado desde a V624 (os registros foram para {@code cuidado_saude}, com o mesmo id): ninguém grava nem
 * lê o conteúdo. Fica só porque as linhas ainda guardam dado de saúde, que a anonimização apaga, e prendem o aluno pela FK, que a
 * importação completa confere. Sai com a tabela, depois da conferência em produção.
 */
@Entity
@Table(name = "lesao_aluno")
public class LesaoAluno {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;

    protected LesaoAluno() {
    }
}
