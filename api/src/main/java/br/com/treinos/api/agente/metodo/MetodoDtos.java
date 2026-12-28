package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.identidade.Secao;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/** Contrato do "Como eu trabalho" e do "O que o Over percebeu". Records com texto da consultoria nunca o imprimem. */
public final class MetodoDtos {

    private MetodoDtos() {
    }

    public record PerguntaRapida(Secao secao, String pergunta, List<String> opcoes) {
    }

    public record ComoEuTrabalho(List<MemoriaDoAgente.TextoDaSecao> secoes, int total, int maximo,
                                 List<PerguntaRapida> comecoRapido) {
    }

    public record SalvarSecao(@NotNull @Size(max = 30_000) String texto, @NotNull String versao) {
        @Override
        public String toString() {
            return "SalvarSecao";
        }
    }

    public record Sugestao(UUID id, Secao secao, String texto, String motivo, AgenteSugestao.Origem origem) {
        @Override
        public String toString() {
            return "Sugestao[" + id + "]";
        }
    }

    public record Sugestoes(boolean ativas, List<Sugestao> itens) {
    }

    public record LigarSugestoes(@NotNull Boolean ativas) {
    }

    /** Campo nulo = o da sugestão; preenchido = o "Editar". */
    public record Aceitar(Secao secao, @Size(max = MemoriaDoAgente.TEXTO_MAXIMO) String texto) {
        @Override
        public String toString() {
            return "Aceitar";
        }
    }
}
