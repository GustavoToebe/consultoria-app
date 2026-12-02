package br.com.treinos.api.placas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import org.hibernate.annotations.TenantId;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Escolha kg ⇄ placas e peso da placa de um exercício do aluno (V131, {@code docs/planos/placas-no-aluno.md}, D5): vale em todos
 * os aparelhos. Peso nulo = ninguém informou (o app conta 5 kg). {@code alteradoEm}: quando a pessoa mudou; o mais novo vence.
 * Some com o aluno ou o exercício (cascade) e na anonimização.
 */
@Entity
@Table(name = "placas_do_exercicio")
@IdClass(PlacasDoExercicio.Chave.class)
public class PlacasDoExercicio {

    /** Chave composta; os nomes são os dos campos {@code @Id} (a consultoria entra pelo {@code @TenantId}). */
    public record Chave(UUID alunoId, UUID exercicioId) implements Serializable {
    }

    @Id
    @Column(name = "aluno_id", nullable = false, updatable = false)
    private UUID alunoId;
    @Id
    @Column(name = "exercicio_id", nullable = false, updatable = false)
    private UUID exercicioId;
    @TenantId
    @Column(name = "consultoria_id", nullable = false, updatable = false)
    private UUID consultoriaId;
    @Column(name = "em_placas", nullable = false)
    private boolean emPlacas;
    @Column(name = "peso_da_placa_kg", precision = 5, scale = 2)
    private BigDecimal pesoDaPlacaKg;
    @Column(name = "alterado_em", nullable = false)
    private Instant alteradoEm;

    protected PlacasDoExercicio() {
    }

    PlacasDoExercicio(UUID alunoId, UUID exercicioId, Instant alteradoEm) {
        this.alunoId = alunoId;
        this.exercicioId = exercicioId;
        this.alteradoEm = alteradoEm;
    }

    /** Nulo mantém o campo. Devolve se algo mudou; só então {@code alteradoEm} anda. */
    boolean alterar(Boolean novoEmPlacas, BigDecimal novoPeso, Instant quando) {
        boolean mudou = (novoEmPlacas != null && novoEmPlacas != emPlacas)
                || (novoPeso != null && (pesoDaPlacaKg == null || novoPeso.compareTo(pesoDaPlacaKg) != 0));
        if (mudou) {
            emPlacas = novoEmPlacas == null ? emPlacas : novoEmPlacas;
            pesoDaPlacaKg = novoPeso == null ? pesoDaPlacaKg : novoPeso;
            alteradoEm = quando;
        }
        return mudou;
    }

    /** Mudança do aparelho já aceita como a mais nova: aplica o que veio e anda {@code alteradoEm} mesmo sem mudar valor. */
    void aplicarDoAparelho(Boolean novoEmPlacas, BigDecimal novoPeso, Instant quando) {
        alterar(novoEmPlacas, novoPeso, quando);
        alteradoEm = quando;
    }

    public UUID getAlunoId() { return alunoId; }
    public UUID getExercicioId() { return exercicioId; }
    public boolean isEmPlacas() { return emPlacas; }
    public BigDecimal getPesoDaPlacaKg() { return pesoDaPlacaKg; }
    public Instant getAlteradoEm() { return alteradoEm; }
}
