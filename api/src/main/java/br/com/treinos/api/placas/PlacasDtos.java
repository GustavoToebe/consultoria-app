package br.com.treinos.api.placas;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Contratos das placas por exercício ({@code app/src/api/tipos.ts}: {@code PlacasDoExercicio}). */
public final class PlacasDtos {

    private PlacasDtos() { }

    /** {@code pesoDaPlacaKg} nulo = ninguém informou (o app conta 5 kg). */
    public record Placas(UUID exercicioId, boolean emPlacas, BigDecimal pesoDaPlacaKg, Instant alteradoEm) {
        static Placas de(PlacasDoExercicio p) {
            return new Placas(p.getExercicioId(), p.isEmPlacas(), p.getPesoDaPlacaKg(), p.getAlteradoEm());
        }
    }

    /** Do aluno: campo ausente (ou nulo) mantém; {@code alteradoNoAparelhoEm} decide quem vence (o mais novo). */
    public record PlacasDoAlunoRequest(Boolean emPlacas, BigDecimal pesoDaPlacaKg, Instant alteradoNoAparelhoEm) { }

    /** Do treinador: só o peso da placa, vale dali em diante. */
    public record PesoDaPlacaRequest(BigDecimal pesoDaPlacaKg) { }
}
