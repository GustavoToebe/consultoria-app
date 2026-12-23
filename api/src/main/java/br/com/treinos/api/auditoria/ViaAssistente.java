package br.com.treinos.api.auditoria;

import br.com.plataforma.comum.web.ConflictException;

import java.util.Set;
import java.util.UUID;

/**
 * Marca, na thread da requisição, que os eventos são do assistente, a pedido de quem está logado. É só rótulo na auditoria:
 * nenhuma permissão consulta isto ({@link #exigirMudanca} só recusa). Quem marca limpa no {@code finally}.
 */
public final class ViaAssistente {

    private record Marca(String nome, Set<UUID> entidades, boolean cartao) {
    }

    private static final ThreadLocal<Marca> ATUAL = new ThreadLocal<>();

    private ViaAssistente() {
    }

    /** {@code entidades} nulo = todo evento; senão só os dessas entidades (a publicação pelo botão do chat). */
    public static void marcar(String nome, Set<UUID> entidades) {
        ATUAL.set(new Marca(nome, entidades, false));
    }

    /** A execução de um cartão de ação sensível: os eventos das entidades dele, e {@link #exigirMudanca} passa a valer. */
    public static void marcarCartao(String nome, Set<UUID> entidades) {
        ATUAL.set(new Marca(nome, entidades, true));
    }

    /**
     * Chamado onde a operação "já estava feita" e devolve sucesso sem gravar: no cartão isso é 409, para a proposta não terminar
     * como executada nem a tela dizer que gravou. Fora dele não faz nada.
     */
    public static void exigirMudanca() {
        Marca m = ATUAL.get();
        if (m != null && m.cartao()) {
            throw new ConflictException("Isto mudou depois do cartão. Confira a situação atual antes de confirmar.", "CONFLITO_EDICAO");
        }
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
