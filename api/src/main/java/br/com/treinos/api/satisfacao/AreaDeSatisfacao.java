package br.com.treinos.api.satisfacao;

import java.util.Optional;

/** As 5 áreas fixas do Passo 2 (D2 do plano): o treinador só liga e desliga; o código vai ao banco (CHECK da V142) e o nome é congelado na resposta. */
public enum AreaDeSatisfacao {
    MONTAGEM_TREINOS("Montagem dos treinos"),
    DIETA("Dieta e alimentação"),
    ATENDIMENTO("Atendimento e suporte"),
    PRAZO_ATUALIZACOES("Prazo das atualizações"),
    APLICATIVO("Uso do aplicativo");

    private final String nome;

    AreaDeSatisfacao(String nome) {
        this.nome = nome;
    }

    public String nome() {
        return nome;
    }

    public static Optional<AreaDeSatisfacao> ler(String codigo) {
        for (AreaDeSatisfacao a : values()) {
            if (a.name().equals(codigo)) {
                return Optional.of(a);
            }
        }
        return Optional.empty();
    }
}
