package br.com.treinos.api.treinoaovivo;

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
 * O último sinal de treino em andamento do aluno (V300). Sem carga nem texto: o progresso sai de {@code execucao_serie}.
 * Só leitura: quem grava é o {@link TreinoAoVivoUpsert}.
 */
@Entity
@Immutable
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

    protected TreinoAoVivo() {
    }

    public UUID getAlunoId() { return alunoId; }
    public UUID getPlanoVersaoId() { return planoVersaoId; }
    public UUID getSessaoUid() { return sessaoUid; }
    public LocalDate getData() { return data; }
    public UUID getExercicioUid() { return exercicioUid; }
    public Instant getIniciadoEm() { return iniciadoEm; }
    public Instant getRecebidoEm() { return recebidoEm; }
    public boolean isEncerrado() { return encerrado; }
}
