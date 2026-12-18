package br.com.treinos.api.marcacaodieta;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Marcação de alimentos da dieta. A resposta do lote reaproveita {@code ExecucaoDtos.LoteResponse}. O que o aluno comeu é
 * dado de dieta: o {@code toString} dos registros nunca mostra o conteúdo (nada disso vai a log).
 */
public final class MarcacaoDaDietaDtos {

    private MarcacaoDaDietaDtos() {
    }

    /** O que foi comido no lugar do item ("Comi o substituto"): a kcal é a dessa quantidade. */
    public record SubstitutoComido(UUID alimentoId, String nome, BigDecimal quantidade, String unidade, BigDecimal kcal) {
        @Override
        public String toString() {
            return "SubstitutoComido[***]";
        }
    }

    /** Valores do momento da marcação (os do item ou, com {@code substituto}, os do substituto). */
    public record AlimentoMarcado(String refeicaoUid, String opcaoUid, String itemUid, BigDecimal kcal, BigDecimal proteina,
                                  BigDecimal carboidrato, BigDecimal gordura, SubstitutoComido substituto) {
        @Override
        public String toString() {
            return "AlimentoMarcado[***]";
        }
    }

    /** Uma refeição que a dieta pedia no dia, para a adesão sair sem reabrir a dieta de então. */
    public record RefeicaoDoDia(String uid, String nome, Integer itens) {
        @Override
        public String toString() {
            return "RefeicaoDoDia[***]";
        }
    }

    /**
     * O dia marcado como está no aparelho. Sem Bean Validation por campo de propósito: registro ruim vira {@code RECUSADO}
     * com motivo, sem derrubar o lote inteiro.
     */
    public record RegistroMarcacao(UUID id, LocalDate data, List<AlimentoMarcado> marcados, List<RefeicaoDoDia> refeicoes,
                                   Instant alteradoNoAparelhoEm) {
        @Override
        public String toString() {
            return "RegistroMarcacao[***]";
        }
    }

    public record LoteMarcacaoRequest(@NotNull @Size(max = 100) List<@NotNull RegistroMarcacao> registros) {
        @Override
        public String toString() {
            return "LoteMarcacaoRequest[***]";
        }
    }

    public record PreferenciaRequest(@NotNull Boolean ativa, @NotNull Instant alteradoNoAparelhoEm) {
    }

    /** O que o aluno e a equipe leem de um dia, sem id. */
    public record MarcacaoDoDia(LocalDate data, List<AlimentoMarcado> marcados, List<RefeicaoDoDia> refeicoes) {
        @Override
        public String toString() {
            return "MarcacaoDoDia[***]";
        }
    }

    /** {@code ativa} falsa = o aluno desligou "Marcar alimentos da dieta"; sem linha de preferência, ligada. */
    public record MarcacoesDaDieta(boolean ativa, List<MarcacaoDoDia> dias) {
        @Override
        public String toString() {
            return "MarcacoesDaDieta[***]";
        }
    }
}
