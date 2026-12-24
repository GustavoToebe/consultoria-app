package br.com.treinos.api.treinoaovivo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** O último sinal de treino em andamento do aluno (V240). Sem carga nem texto: o progresso sai de {@code execucao_serie}. */
@Entity
@Table(name = "treino_ao_vivo")
public class TreinoAoVivo {

    @Id
    @Column(name = "aluno_id")
    private UUID alunoId;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "plano_versao_id", nullable = false)
    private UUID planoVersaoId;

    @Column(name = "sessao_uid", nullable = false)
    private UUID sessaoUid;

    @Column(nullable = false)
    private LocalDate data;

    @Column(name = "exercicio_uid")
    private UUID exercicioUid;

    @Column(name = "iniciado_em", nullable = false)
    private Instant iniciadoEm;

    @Column(name = "recebido_em", nullable = false)
    private Instant recebidoEm;

    @Column(nullable = false)
    private boolean encerrado;

    @Column(nullable = false)
    private long sequencia;

    protected TreinoAoVivo() {
    }

    TreinoAoVivo(UUID alunoId) {
        this.alunoId = alunoId;
    }

    boolean mesmoTreino(UUID versaoId, UUID sessao, LocalDate dia) {
        return versaoId.equals(planoVersaoId) && sessao.equals(sessaoUid) && dia.equals(data);
    }

    void sinalizar(UUID versaoId, UUID sessao, LocalDate dia, UUID exercicio, Instant inicio, Instant agora, long numero) {
        planoVersaoId = versaoId;
        sessaoUid = sessao;
        data = dia;
        exercicioUid = exercicio;
        iniciadoEm = inicio;
        recebidoEm = agora;
        encerrado = false;
        sequencia = numero;
    }

    void encerrar(Instant agora, long numero) {
        encerrado = true;
        recebidoEm = agora;
        sequencia = numero;
    }

    public UUID getAlunoId() { return alunoId; }
    public UUID getPlanoVersaoId() { return planoVersaoId; }
    public UUID getSessaoUid() { return sessaoUid; }
    public LocalDate getData() { return data; }
    public UUID getExercicioUid() { return exercicioUid; }
    public Instant getIniciadoEm() { return iniciadoEm; }
    public Instant getRecebidoEm() { return recebidoEm; }
    public boolean isEncerrado() { return encerrado; }
    public long getSequencia() { return sequencia; }
}
