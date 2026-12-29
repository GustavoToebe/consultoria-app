package br.com.treinos.api.agente;

import java.math.BigDecimal;

/**
 * Os modelos que o Over usa e a tabela de preços deles: US$ por 1 milhão de tokens (entrada, saída, leitura de cache e escrita
 * de cache de 5 minutos), conferidos na tabela da Anthropic em 29/12. Modelo sem preço não existe aqui, então nada sai de
 * graça. O Haiku 5.5 cobra 5 vezes mais quando o prompt (entrada + cache) passa de 100 mil tokens.
 */
public enum ModeloDoOver {

    HAIKU("claude-haiku-5-5", "0.10", "0.50", "0.01", "0.125", 100_000),
    SONNET("claude-sonnet-5-6", "2", "10", "0.10", "2.50", Long.MAX_VALUE),
    OPUS("claude-opus-5-6", "4", "20", "0.20", "5", Long.MAX_VALUE);

    private final String id;
    private final BigDecimal entrada;
    private final BigDecimal saida;
    private final BigDecimal cacheLido;
    private final BigDecimal cacheGravado;
    private final long promptLongo;

    ModeloDoOver(String id, String entrada, String saida, String cacheLido, String cacheGravado, long promptLongo) {
        this.id = id;
        this.entrada = new BigDecimal(entrada);
        this.saida = new BigDecimal(saida);
        this.cacheLido = new BigDecimal(cacheLido);
        this.cacheGravado = new BigDecimal(cacheGravado);
        this.promptLongo = promptLongo;
    }

    public String id() {
        return id;
    }

    BigDecimal entrada() {
        return entrada;
    }

    BigDecimal saida() {
        return saida;
    }

    BigDecimal cacheLido() {
        return cacheLido;
    }

    BigDecimal cacheGravado() {
        return cacheGravado;
    }

    long promptLongo() {
        return promptLongo;
    }
}
