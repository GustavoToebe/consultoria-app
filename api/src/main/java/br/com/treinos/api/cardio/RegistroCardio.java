package br.com.treinos.api.cardio;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Leitura de {@code registro_cardio}; quem grava é o {@link CardioUpsert}. */
@Entity
@Table(name = "registro_cardio")
public class RegistroCardio {

    @Id
    private UUID id;

    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;

    @Column(name = "aluno_id", nullable = false)
    private UUID alunoId;

    @Column(nullable = false)
    private LocalDate data;

    @Column(nullable = false)
    private String tipo;

    @Column(name = "plano_versao_id")
    private UUID planoVersaoId;

    @Column(name = "sessao_uid")
    private UUID sessaoUid;

    @Column(name = "exercicio_uid")
    private UUID exercicioUid;

    @Column(name = "serie_uid")
    private UUID serieUid;

    @Column(name = "exercicio_id")
    private UUID exercicioId;

    @Column(name = "duracao_seg", nullable = false)
    private Integer duracaoSeg;

    @Column(name = "distancia_m")
    private Integer distanciaM;

    private BigDecimal inclinacao;

    private BigDecimal nivel;

    private Integer andares;

    @Column(name = "batimento_medio")
    private Short batimentoMedio;

    private Integer calorias;

    private Short esforco;

    @Column(nullable = false)
    private boolean removido;

    @Column(name = "plano_anterior", nullable = false)
    private boolean planoAnterior;

    @Column(name = "alterado_no_aparelho_em", nullable = false)
    private Instant alteradoNoAparelhoEm;

    protected RegistroCardio() {
    }

    UUID getPlanoVersaoId() { return planoVersaoId; }
    UUID getExercicioUid() { return exercicioUid; }
    UUID getSerieUid() { return serieUid; }
    UUID getExercicioId() { return exercicioId; }

    boolean isPlanoAnterior() {
        return planoAnterior;
    }

    /** {@code restrito}: sem batimento, calorias e esforço. */
    CardioDtos.Registro registro(boolean restrito) {
        return new CardioDtos.Registro(id, data, tipo, planoVersaoId, sessaoUid, exercicioUid, serieUid, exercicioId, duracaoSeg,
                distanciaM, inclinacao, nivel, andares,
                restrito || batimentoMedio == null ? null : Integer.valueOf(batimentoMedio),
                restrito ? null : calorias,
                restrito || esforco == null ? null : Integer.valueOf(esforco),
                removido, alteradoNoAparelhoEm);
    }

    @Override
    public String toString() {
        return "RegistroCardio[id=" + id + "]";
    }
}
