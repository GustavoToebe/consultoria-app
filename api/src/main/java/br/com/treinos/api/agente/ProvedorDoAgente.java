package br.com.treinos.api.agente;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;

import java.time.Duration;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/**
 * O provedor de IA do agente (hoje só o Claude, {@link ClienteClaudeAgente}). Interface para os testes trocarem por um provedor
 * simulado: a suíte nunca chama a API paga.
 */
public interface ProvedorDoAgente {

    /**
     * {@code sistemaFixo}: prompt fixo do servidor; {@code sistemaDaConsultoria}: identidade e preferências (bloco cacheado à parte);
     * {@code ferramentas}: definições no formato do Claude; {@code mensagens}: blocos {@code role}/{@code content} no formato do Claude;
     * {@code prazoRestante}: o que sobra do prazo total da mensagem (nulo = só o tempo limite de uma chamada); a chamada nunca passa dele;
     * {@code motor}: o modelo e o esforço desta chamada ({@link MotoresDoOver}); sem ele, o padrão (Haiku).
     */
    record Pedido(String sistemaFixo, String sistemaDaConsultoria, ArrayNode ferramentas, ArrayNode mensagens, int maxTokens,
                  Duration prazoRestante, MotoresDoOver.Motor motor) {
        public Pedido(String sistemaFixo, String sistemaDaConsultoria, ArrayNode ferramentas, ArrayNode mensagens, int maxTokens,
                      Duration prazoRestante) {
            this(sistemaFixo, sistemaDaConsultoria, ferramentas, mensagens, maxTokens, prazoRestante, MotoresDoOver.Motor.PADRAO);
        }

        public Pedido(String sistemaFixo, String sistemaDaConsultoria, ArrayNode ferramentas, ArrayNode mensagens, int maxTokens) {
            this(sistemaFixo, sistemaDaConsultoria, ferramentas, mensagens, maxTokens, null);
        }

        /** Nunca imprime o conteúdo (dado de aluno, preferências e conversa). */
        @Override
        public String toString() {
            return "PedidoAoProvedor[" + mensagens.size() + " mensagens]";
        }
    }

    /** {@code conteudo} é a lista de blocos da resposta ({@code text} e {@code tool_use}); {@code paradaPor} é o {@code stop_reason}. */
    record Resposta(ArrayNode conteudo, String paradaPor, UsoDoProvedor uso) {
        @Override
        public String toString() {
            return "RespostaDoProvedor[" + paradaPor + "]";
        }

        public JsonNode bloco(int i) {
            return conteudo.get(i);
        }
    }

    /** Falha de rede, tempo esgotado, 429/5xx ou recusa do provedor: {@link AgenteProvedorIndisponivelException}. */
    Resposta completar(Pedido pedido);

    /** A mesma chamada, para o turno que a pessoa pode parar: {@code parou} é conferido antes de uma nova tentativa. */
    default Resposta completarComParada(Pedido pedido, BooleanSupplier parou) {
        return completar(pedido);
    }

    /**
     * A mesma chamada em fluxo: {@code aoTexto} recebe o texto conforme ele chega, na thread de quem chamou; a resposta devolvida
     * vale como a de {@link #completar(Pedido)}. {@code prazoRestante} é o prazo do fluxo inteiro. Sem fluxo (provedor simulado),
     * o texto vem de uma vez.
     */
    default Resposta completar(Pedido pedido, Consumer<String> aoTexto) {
        Resposta resposta = completar(pedido);
        for (JsonNode bloco : resposta.conteudo()) {
            if ("text".equals(bloco.path("type").asString(""))) {
                aoTexto.accept(bloco.path("text").asString(""));
            }
        }
        return resposta;
    }
}
