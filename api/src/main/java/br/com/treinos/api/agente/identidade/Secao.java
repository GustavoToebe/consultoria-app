package br.com.treinos.api.agente.identidade;

/** As seções do "Como eu trabalho". A linha sem seção (gravada antes delas) cai no grupo da categoria; nada é copiado. */
public enum Secao {
    DIVISAO("Divisão de treino"),
    VOLUME("Volume e séries"),
    DESCANSO("Descanso"),
    TECNICAS("Técnicas"),
    EXERCICIOS("Exercícios preferidos e evitados"),
    DIETA("Dieta"),
    JEITO_DE_FALAR("Jeito de falar com o aluno"),
    OUTROS("Outros");

    private final String titulo;

    Secao(String titulo) {
        this.titulo = titulo;
    }

    public String titulo() {
        return titulo;
    }

    static Secao daCategoria(String categoria) {
        return switch (categoria) {
            case "DIETA" -> DIETA;
            case "APELIDO", "ESTILO" -> JEITO_DE_FALAR;
            default -> OUTROS;
        };
    }

    /** A categoria (coluna obrigatória) de quem nasce já com seção. */
    String categoria() {
        return switch (this) {
            case DIETA -> "DIETA";
            case JEITO_DE_FALAR -> "ESTILO";
            default -> "TREINO";
        };
    }
}
