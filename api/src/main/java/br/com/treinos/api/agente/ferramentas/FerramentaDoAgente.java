package br.com.treinos.api.agente.ferramentas;

import tools.jackson.databind.JsonNode;

import java.util.function.BooleanSupplier;

/**
 * Uma ferramenta do assistente. {@code permitida} diz se quem está logado pode usá-la (a mesma permissão da rota equivalente) e
 * vale duas vezes: o modelo só recebe a definição das permitidas e a execução confere de novo. {@code esquema} é o JSON Schema da
 * entrada. Nenhuma ferramenta publica nem mexe em dado publicado: as de escrita só gravam rascunho.
 */
public record FerramentaDoAgente(String nome, String descricao, String esquema, BooleanSupplier permitida, Executor executor) {

    @FunctionalInterface
    public interface Executor {
        /** Devolve o resultado em JSON (dado do sistema) ou lança {@link ErroDaFerramenta}. */
        JsonNode executar(JsonNode entrada, ContextoDoAgente contexto);
    }
}
