package br.com.treinos.api.agente.ferramentas;

import java.util.List;

/**
 * Falha esperada de uma ferramenta (dado não encontrado, regra do plano, permissão): vai ao modelo como resultado de erro para ele
 * explicar ou corrigir. A mensagem é fixa e nunca repete valor recusado.
 */
public class ErroDaFerramenta extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final transient List<String> detalhes;

    public ErroDaFerramenta(String mensagem) {
        this(mensagem, List.of());
    }

    public ErroDaFerramenta(String mensagem, List<String> detalhes) {
        super(mensagem);
        this.detalhes = detalhes;
    }

    public List<String> detalhes() {
        return detalhes;
    }
}
