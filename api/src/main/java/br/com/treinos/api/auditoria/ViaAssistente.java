package br.com.treinos.api.auditoria;

/**
 * Marca, na thread da requisição, que os eventos são do assistente, a pedido de quem está logado. É só rótulo na auditoria:
 * nenhuma permissão consulta isto. Quem marca limpa no {@code finally}.
 */
public final class ViaAssistente {

    private static final ThreadLocal<String> ATUAL = new ThreadLocal<>();

    private ViaAssistente() {
    }

    public static void marcar(String nome) {
        ATUAL.set(nome);
    }

    public static void limpar() {
        ATUAL.remove();
    }

    static String nome() {
        return ATUAL.get();
    }
}
