package br.com.treinos.api.notas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Nota do aluno num exercício do treino de um dia (V199). Só leitura pelo JPA: a gravação é o upsert idempotente do
 * {@link NotaDeExercicioUpsert} (SQL nativo, com a consultoria e o aluno sempre explícitos). O {@code texto} é dado sensível do
 * aluno (nulo = nota apagada): não vai a {@code toString}, log nem auditoria.
 */
@Entity
@Immutable
@Table(name = "nota_de_exercicio")
public class NotaDeExercicio {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false)
    private UUID alunoId;

    @Column(name = "plano_versao_id", nullable = false)
    private UUID planoVersaoId;

    @Column(name = "sessao_uid", nullable = false)
    private UUID sessaoUid;

    @Column(name = "exercicio_uid", nullable = false)
    private UUID exercicioUid;

    /** Exercício da biblioteca (o da alternativa, se o aluno trocou); nulo no exercício livre. */
    @Column(name = "exercicio_id")
    private UUID exercicioId;

    @Column(nullable = false)
    private LocalDate data;

    private String texto;

    @Column(nullable = false)
    private String situacao;

    @Column(name = "alterado_no_aparelho_em", nullable = false)
    private Instant alteradoNoAparelhoEm;

    @Column(name = "visto_em")
    private Instant vistoEm;

    protected NotaDeExercicio() {
    }

    public UUID getId() { return id; }
    public UUID getConsultoriaId() { return consultoriaId; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getPlanoVersaoId() { return planoVersaoId; }
    public UUID getSessaoUid() { return sessaoUid; }
    public UUID getExercicioUid() { return exercicioUid; }
    public UUID getExercicioId() { return exercicioId; }
    public LocalDate getData() { return data; }
    public String getTexto() { return texto; }
    public String getSituacao() { return situacao; }
    public Instant getAlteradoNoAparelhoEm() { return alteradoNoAparelhoEm; }
    public Instant getVistoEm() { return vistoEm; }

    @Override
    public String toString() {
        return "NotaDeExercicio[id=" + id + "]";
    }
}
