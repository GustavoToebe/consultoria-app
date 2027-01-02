package br.com.treinos.api.ligacoes;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Contrato das rotas {@code /ligacoes-de-exercicio}. */
public final class LigacaoDtos {

    /** Quantos nomes por chamada. */
    static final int MAXIMO_DE_ITENS = 200;

    private LigacaoDtos() {
    }

    /** Um nome digitado no treino sem ligação: quantos alunos e quantos modelos o têm. */
    public record NomeSemLigacao(String nome, boolean cardio, int alunos, int modelos) {
    }

    /** {@code trocaLivreLigada} falso: a tela avisa que a ligação sozinha não traz o botão "Trocar exercício". */
    public record Pendentes(boolean trocaLivreLigada, List<NomeSemLigacao> nomes) {
    }

    /** O catálogo padrão inteiro, enxuto: a sugestão é calculada no app. */
    public record ExercicioDoCatalogo(UUID id, String nome, boolean cardio, String grupoMuscular) {
    }

    /** Exatamente um de {@code exercicioId} (da biblioteca) ou {@code catalogoId} (copia para a biblioteca e liga). */
    public record ItemParaLigar(@NotBlank @Size(max = 160) String nome, boolean cardio, UUID exercicioId, UUID catalogoId) {
    }

    public record LigarRequest(@NotEmpty @Size(max = MAXIMO_DE_ITENS) List<@Valid @NotNull ItemParaLigar> itens) {
    }

    /** Por que um item não ligou; os outros do lote seguem. */
    public enum Motivo { EXERCICIO_NAO_ENCONTRADO, TIPO_DIFERENTE, NADA_A_LIGAR }

    public record Ligacao(String nome, boolean cardio, boolean ligado, Motivo motivo, UUID exercicioId, int alunos, int modelos,
                          int series) {
    }

    public record Ligacoes(List<Ligacao> resultados) {
    }

    /** Um nome ligado a um exercício, somando alunos e modelos; {@code ligadoEm} é o mais recente. */
    public record Ligado(String nome, boolean cardio, UUID exercicioId, String exercicioNome, int alunos, int modelos,
                         Instant ligadoEm) {
    }

    public record Ligados(List<Ligado> ligados) {
    }

    public record ItemParaDesfazer(@NotBlank @Size(max = 160) String nome, boolean cardio, @NotNull UUID exercicioId) {
    }

    public record DesfazerRequest(@NotEmpty @Size(max = MAXIMO_DE_ITENS) List<@Valid @NotNull ItemParaDesfazer> itens) {
    }

    public record Desfeito(String nome, boolean cardio, UUID exercicioId, int alunos, int modelos, int series) {
    }

    public record Desfeitos(List<Desfeito> resultados) {
    }

    /** Na exportação do aluno: as ligações dos planos dele, inclusive as desfeitas. */
    public record LigacaoExportada(String nome, boolean cardio, UUID exercicioId, Instant ligadoEm, Instant desfeitaEm) {
    }
}
