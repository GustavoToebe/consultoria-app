package br.com.treinos.api.agente;

/** O que o provedor contou numa resposta; só números (nunca vai ao app com este nome). */
public record UsoDoProvedor(long entrada, long saida, long cacheLido, long cacheGravado) {

    public static final UsoDoProvedor ZERO = new UsoDoProvedor(0, 0, 0, 0);

    public UsoDoProvedor mais(UsoDoProvedor outro) {
        return new UsoDoProvedor(entrada + outro.entrada, saida + outro.saida, cacheLido + outro.cacheLido,
                cacheGravado + outro.cacheGravado);
    }
}
