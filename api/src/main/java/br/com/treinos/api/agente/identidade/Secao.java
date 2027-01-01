package br.com.treinos.api.agente.identidade;

import java.util.Arrays;
import java.util.stream.Stream;

/** As seções do "Como eu trabalho". A linha sem seção (gravada antes delas) cai no grupo da categoria; nada é copiado. */
public enum Secao {
    DIVISAO("Divisão de treino"),
    VOLUME("Volume e séries"),
    DESCANSO("Descanso"),
    TECNICAS("Técnicas"),
    EXERCICIOS("Exercícios preferidos e evitados"),
    DIETA("Dieta"),
    JEITO_DE_FALAR("Jeito de falar com o aluno"),
    OUTROS("Outros"),
    /** O que "Ensinar com os seus posts" guardou: entra só na escrita de post, nunca na conversa. */
    POSTS("Nos meus posts");

    private final String titulo;

    Secao(String titulo) {
        this.titulo = titulo;
    }

    /** As que a conversa usa e pode preencher. */
    public static Stream<Secao> daConversa() {
        return Arrays.stream(values()).filter(s -> s != POSTS);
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
            case JEITO_DE_FALAR, POSTS -> "ESTILO";
            default -> "TREINO";
        };
    }
}
