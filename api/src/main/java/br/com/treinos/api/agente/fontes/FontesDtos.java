package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.agente.fontes.AgenteFonte.Situacao;
import br.com.treinos.api.agente.fontes.AgenteFonte.Tipo;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contrato das rotas de {@code /agente/fontes}. Records com texto da fonte nunca o imprimem. */
public final class FontesDtos {

    private FontesDtos() {
    }

    /** Em que o material pode ser usado; nulo = sim. */
    public record Usos(Boolean usarEmTreinos, Boolean usarEmDietas, Boolean usarEmPosts) {
    }

    public record TextoRequest(@NotNull UUID pedidoId, String nome, String texto, boolean possoUsar, Boolean usarEmTreinos,
                               Boolean usarEmDietas, Boolean usarEmPosts) {
        @Override
        public String toString() {
            return "TextoRequest[" + pedidoId + "]";
        }
    }

    public record AlterarRequest(String nome, @NotNull Boolean ligada, @NotNull Boolean usarEmTreinos, @NotNull Boolean usarEmDietas,
                                 @NotNull Boolean usarEmPosts, @NotNull Long versao) {
        @Override
        public String toString() {
            return "AlterarRequest";
        }
    }

    public record TrechoRequest(String titulo, String texto, @NotNull Long versao) {
        @Override
        public String toString() {
            return "TrechoRequest";
        }
    }

    /** {@code creditosPrevistos} inclui o resumo; {@code envioPermitido} = falso só quando precisa do provedor e o envio está desligado. */
    public record Previsao(Tipo tipo, boolean precisaDoProvedor, Integer paginas, long creditosPrevistos, long creditosDisponiveis,
                           boolean envioPermitido) {
    }

    public record Fonte(UUID id, String nome, Tipo tipo, Situacao situacao, String motivo, String resumo, List<String> perguntas,
                        boolean resumoPendente, boolean usarEmTreinos, boolean usarEmDietas, boolean usarEmPosts, boolean ligada,
                        Integer paginas, int caracteres, long creditosGastos, int trechosBloqueados, int nomesAConferir,
                        Instant enviadaEm, String confirmadaPor, Instant confirmadaEm, long versao) {
        @Override
        public String toString() {
            return "Fonte[" + id + "]";
        }
    }

    public record Trecho(UUID id, int ordem, String titulo, Integer pagina, String texto, boolean bloqueado, long versao) {
        @Override
        public String toString() {
            return "Trecho[" + id + "]";
        }
    }

    /** {@code ocultado}: quantos saíram de cada tipo (CPF, EMAIL, TELEFONE, CEP, NOME_DE_ALUNO); o valor não é guardado. */
    public record Detalhe(Fonte fonte, Map<String, Integer> ocultado, List<String> nomesAConferir, List<Trecho> trechos) {
        @Override
        public String toString() {
            return "Detalhe[" + fonte.id() + "]";
        }
    }
}
