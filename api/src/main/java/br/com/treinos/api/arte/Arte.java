package br.com.treinos.api.arte;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

import java.util.List;

/**
 * Descrição de uma imagem para redes sociais: medidas, fundo e os elementos, desenhados na ordem da lista. Não tem bytes nem
 * dado de aluno: a foto é só um lugar e um índice. É o contrato entre a prévia do app ({@code arte/PreviaDaArte}, tipos em
 * {@code app/src/dominio/arte.ts}) e o arquivo ({@link RenderizadorDeArte}). Cores em {@code #RRGGBB}.
 */
public record Arte(int largura, int altura, String fundo, List<Elemento> elementos) {

    /** {@code tipo} no JSON: os nomes de {@code ElementoDaArte} no app. */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "tipo")
    @JsonSubTypes({
            @JsonSubTypes.Type(value = Forma.class, name = "forma"), @JsonSubTypes.Type(value = Halo.class, name = "halo"),
            @JsonSubTypes.Type(value = Foto.class, name = "foto"), @JsonSubTypes.Type(value = Desfoque.class, name = "desfoque"),
            @JsonSubTypes.Type(value = Logo.class, name = "logo"), @JsonSubTypes.Type(value = Texto.class, name = "texto"),
            @JsonSubTypes.Type(value = Traco.class, name = "traco")})
    public sealed interface Elemento permits Forma, Halo, Foto, Desfoque, Logo, Texto, Traco {
        Retangulo lugar();
    }

    /** Retângulo de uma cor só, com cantos arredondados se {@code raio} > 0. */
    public record Forma(Retangulo lugar, String cor, int raio) implements Elemento {
    }

    /** Um ponto de um {@link Traco}, contado do canto do lugar dele. */
    public record Ponto(int x, int y) {
    }

    /**
     * Linha pelos pontos, de {@code espessura} px, com pontas e cantos redondos; com {@code cheio}, fecha e preenche (a espessura
     * arredonda os cantos). Os pontos podem passar do lugar e da arte.
     */
    public record Traco(Retangulo lugar, List<Ponto> pontos, String cor, int espessura, boolean cheio,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Brilho brilho) implements Elemento {
    }

    /**
     * Luz difusa atrás de tudo: degradê radial na elipse do lugar, da cor no meio (a {@code opacidade} em %) até sumir na borda.
     */
    public record Halo(Retangulo lugar, String cor, int opacidade) implements Elemento {
    }

    /**
     * Brilho em volta das letras ou de um traço: {@code camadas} contornos da cor, um sobre o outro, cada um com a {@code opacidade} em %; o
     * mais largo passa {@code raio} px do desenho da letra. Sem desfoque: a tela e o arquivo fazem a mesma conta.
     */
    public record Brilho(String cor, int raio, int camadas, int opacidade) {
    }

    /** A foto {@code indice} da lista que o renderizador recebe, cobrindo o lugar com o enquadramento dela. */
    public record Foto(Retangulo lugar, int raio, int indice) implements Elemento {
    }

    /** A foto {@code indice} inteira (já girada, sem zoom nem centro) cobrindo o lugar, desfocada e escurecida: é fundo. */
    public record Desfoque(Retangulo lugar, int indice) implements Elemento {
    }

    public enum Alinhamento { ESQUERDA, DIREITA }

    /** A logo inteira, no meio do lugar ou encostada num lado com {@code alinhar}. */
    public record Logo(Retangulo lugar, @JsonInclude(JsonInclude.Include.NON_NULL) Alinhamento alinhar) implements Elemento {

        public Logo(Retangulo lugar) {
            this(lugar, null);
        }
    }

    /**
     * Texto no meio do lugar, ou encostado num lado com {@code alinhar}: o maior tamanho entre {@code minimo} e {@code maximo} que
     * cabe em até {@code linhas} ({@link TextoDaArte}). {@code entrelinha}, em centésimos do tamanho, troca a altura de linha.
     */
    public record Texto(Retangulo lugar, String texto, FonteDaArte fonte, String cor, int maximo, int minimo, int linhas,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Alinhamento alinhar,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Integer entrelinha,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Brilho brilho) implements Elemento {

        public Texto(Retangulo lugar, String texto, FonteDaArte fonte, String cor, int maximo, int minimo, int linhas) {
            this(lugar, texto, fonte, cor, maximo, minimo, linhas, null, null, null);
        }
    }

    /** Os lugares das fotos, na ordem dos índices. */
    public List<Retangulo> lugaresDasFotos() {
        return elementos.stream().filter(Foto.class::isInstance).map(Foto.class::cast)
                .sorted(java.util.Comparator.comparingInt(Foto::indice)).map(Foto::lugar).toList();
    }
}
