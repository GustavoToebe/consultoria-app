package br.com.treinos.api.auditoria;

import java.util.Set;
import java.util.UUID;

/**
 * Marca, na thread da requisição, que os eventos são do assistente, a pedido de quem está logado. É só rótulo na auditoria:
 * nenhuma permissão consulta isto. Quem marca limpa no {@code finally}.
 */
public final class ViaAssistente {

    private record Marca(String nome, Set<UUID> entidades) {
    }

    private static final ThreadLocal<Marca> ATUAL = new ThreadLocal<>();

    private ViaAssistente() {
    }

    /** {@code entidades} nulo = todo evento; senão só os dessas entidades (a publicação pelo botão do chat). */
    public static void marcar(String nome, Set<UUID> entidades) {
        ATUAL.set(new Marca(nome, entidades));
    }

    public static void limpar() {
        ATUAL.remove();
    }

    static String nomePara(UUID entidadeId) {
        Marca m = ATUAL.get();
        if (m == null) return null;
        return m.entidades() == null || (entidadeId != null && m.entidades().contains(entidadeId)) ? m.nome() : null;
    }
}
