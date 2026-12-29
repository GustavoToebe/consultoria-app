package br.com.treinos.api.atencao;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.util.UUID;

/**
 * O aviso, dentro do app, de uma nota que o aluno escreveu num treino (V199, regra "Nota no treino"): um por nota que nasceu com
 * texto, só se a regra estava ligada para o aluno, independente do push. Só ids e datas: nunca o texto da nota nem nome. Sai com a
 * nota e com o aluno (cascade). {@code vistoEm} e {@code vistoPor} são gravados só pelos updates JPQL do repositório, no "Visto" (PUT .../notas/visto, PUT/DELETE .../avisos/{id}/visto); texto novo do aluno zera o da nota e o do aviso ({@code NotaDeExercicioUpsert}).
 */
@Entity
@Table(name = "aviso_nota_no_treino")
public class AvisoNotaNoTreino {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Column(name = "nota_id", nullable = false, updatable = false)
    private UUID notaId;
    @Column(name = "criado_em", nullable = false, updatable = false)
    private Instant criadoEm;
    @Column(name = "visto_em", insertable = false, updatable = false)
    private Instant vistoEm;
    @Column(name = "visto_por", insertable = false, updatable = false)
    private UUID vistoPor;

    protected AvisoNotaNoTreino() {
    }

    AvisoNotaNoTreino(UUID alunoId, UUID notaId, Instant agora) {
        this.alunoId = alunoId;
        this.notaId = notaId;
        this.criadoEm = agora;
    }

    public UUID getId() { return id; }
    public UUID getAlunoId() { return alunoId; }
    public UUID getNotaId() { return notaId; }
    public Instant getCriadoEm() { return criadoEm; }
    public Instant getVistoEm() { return vistoEm; }
    public UUID getVistoPor() { return vistoPor; }
}
