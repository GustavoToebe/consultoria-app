package br.com.treinos.api.treinoaovivo;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos do acompanhamento ao vivo. Nada de foto, nota, observação ou comentário do aluno em resposta nenhuma. */
public final class TreinoAoVivoDtos {

    private TreinoAoVivoDtos() {
    }

    /**
     * Sinal do app do aluno: ao começar, ao retomar, a cada 30 s ({@code ativo}) e ao concluir ou descartar
     * ({@code ativo = false}). {@code sequencia} é o relógio do aparelho, só para ordenar os sinais dele.
     */
    public record Sinal(@NotNull UUID planoVersaoId, @NotNull UUID sessaoUid, @NotNull LocalDate data, UUID exercicioUid,
                        Instant iniciadoEm, @NotNull Boolean ativo, @NotNull Long sequencia) {
    }

    /** Escolha do próprio aluno: desligado, nenhum sinal dele é guardado nem mostrado à equipe. */
    public record Preferencia(@NotNull Boolean ligado) {
    }

    /** Uma linha do "Treinando agora". */
    public record Treinando(UUID alunoId, String nome, String sessao, String exercicio, int seriesFeitas, int seriesTotal,
                            long atualizadoHaSegundos, boolean atrasado) {
        @Override
        public String toString() {
            return "Treinando[...]";
        }
    }

    public record Agora(List<Treinando> itens) {
    }

    public record Serie(String tipo, boolean feita, BigDecimal carga, Integer repeticoes) {
    }

    public record Exercicio(String nome, boolean atual, List<Serie> series) {
    }

    /** {@code volumeKg} = carga × repetições das séries de trabalho feitas (sem aquecimento e preparação); nulo sem número. */
    public record Detalhe(String sessao, Instant iniciadoEm, long duracaoSegundos, long atualizadoHaSegundos, boolean atrasado,
                          int seriesFeitas, int seriesTotal, BigDecimal volumeKg, List<Exercicio> exercicios) {
    }

    /** O último sinal guardado, para a exportação LGPD do aluno. */
    public record SinalExportado(LocalDate data, UUID planoVersaoId, UUID sessaoUid, UUID exercicioUid, Instant iniciadoEm,
                                 Instant recebidoEm, boolean encerrado) {
    }

    /** {@code treino} nulo = o aluno não está treinando agora (ou desligou o acompanhamento). */
    public record DoAluno(Detalhe treino) {
    }
}
