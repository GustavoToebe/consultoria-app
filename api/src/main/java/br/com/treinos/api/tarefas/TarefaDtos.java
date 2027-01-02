package br.com.treinos.api.tarefas;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class TarefaDtos {

    private TarefaDtos() {
    }

    /**
     * Corpo de criar ({@code pedidoId}) e de alterar ({@code versao}). {@code hora} é {@code HH:MM}. No máximo um entre
     * {@code alunoId} e {@code inscricaoId}. O {@code toString} não repete o texto (pode citar aluno).
     */
    public record TarefaRequest(UUID pedidoId, String titulo, String observacao, LocalDate data, LocalTime hora,
                                Repeticao repeticao, List<DayOfWeek> diasDaSemana, UUID alunoId, UUID inscricaoId, Long versao) {
        @Override
        public String toString() {
            return "TarefaRequest";
        }
    }

    public enum TipoDePessoa { ALUNO, INTERESSADO }

    /** {@code id} e {@code nome} nulos: quem pede perdeu o acesso (sem nome e sem link). */
    public record Pessoa(TipoDePessoa tipo, UUID id, String nome) {
        @Override
        public String toString() {
            return "Pessoa";
        }
    }

    public record TarefaResponse(UUID id, String titulo, String observacao, LocalDate data, String hora, Repeticao repeticao,
                                 List<DayOfWeek> diasDaSemana, Pessoa pessoa, Instant concluidaEm, long versao) {
        @Override
        public String toString() {
            return "TarefaResponse[" + id + "]";
        }
    }

    /** Na exportação do aluno (só as de quem exporta). */
    public record TarefaExportada(Instant criadaEm, String titulo, String observacao, LocalDate data, LocalTime hora,
                                  Repeticao repeticao, Instant concluidaEm) {
        @Override
        public String toString() {
            return "TarefaExportada";
        }
    }
}
