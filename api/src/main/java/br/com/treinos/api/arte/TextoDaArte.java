package br.com.treinos.api.arte;

import java.util.ArrayList;
import java.util.List;

/**
 * Onde cada linha de um {@link Arte.Texto} sai: o maior tamanho que cabe no lugar, quebrando por palavra. Função pura, espelhada
 * em {@code ajustarTexto} ({@code app/src/dominio/arte.ts}); os casos de {@code paridade-arte/arte-casos.json} travam os dois.
 */
public final class TextoDaArte {

    /** Altura de linha, em centésimos do tamanho da fonte, do texto que não escolhe a sua. */
    private static final int ENTRELINHA = 115;
    private static final int PASSO = 2;
    private static final String RETICENCIAS = "…";

    private TextoDaArte() {
    }

    /** {@code base} é a linha de base, em px da arte. */
    public record Linha(String texto, double base) {
    }

    /** {@code cortado}: nem no menor tamanho coube, e o fim virou reticências. */
    public record Resultado(int tamanho, List<Linha> linhas, boolean cortado) {
    }

    public static Resultado ajustar(Arte.Texto t) {
        String[] palavras = limpar(t.texto()).split(" ");
        for (int tamanho = t.maximo(); tamanho >= t.minimo(); tamanho -= PASSO) {
            List<String> linhas = quebrar(palavras, t, tamanho);
            if (linhas != null && linhas.size() <= t.linhas() && linhas.size() * tamanho * entrelinha(t) <= t.lugar().altura() * 100) {
                return posicionar(linhas, t, tamanho, false);
            }
        }
        return posicionar(cortar(palavras, t), t, t.minimo(), true);
    }

    public static int entrelinha(Arte.Texto t) {
        return t.entrelinha() == null ? ENTRELINHA : t.entrelinha();
    }

    /** Espaços repetidos, quebras de linha e o espaço rígido viram um espaço só. */
    public static String limpar(String texto) {
        return texto.replaceAll("[\\s\\u00A0]+", " ").strip();
    }

    private static boolean cabe(String linha, Arte.Texto t, int tamanho) {
        return (long) t.fonte().largura(linha) * tamanho <= t.lugar().largura() * 1000L;
    }

    /** Linhas cheias da esquerda para a direita; {@code null} se uma palavra sozinha não cabe. */
    private static List<String> quebrar(String[] palavras, Arte.Texto t, int tamanho) {
        List<String> linhas = new ArrayList<>();
        String atual = "";
        for (String palavra : palavras) {
            if (!cabe(palavra, t, tamanho)) {
                return null;
            }
            String junta = atual.isEmpty() ? palavra : atual + " " + palavra;
            if (cabe(junta, t, tamanho)) {
                atual = junta;
            } else {
                linhas.add(atual);
                atual = palavra;
            }
        }
        linhas.add(atual);
        return linhas;
    }

    /** No menor tamanho: as linhas que cabem, e na última o que cabe com reticências. */
    private static List<String> cortar(String[] palavras, Arte.Texto t) {
        int maximo = Math.max(1, Math.min(t.linhas(), t.lugar().altura() * 100 / (t.minimo() * entrelinha(t))));
        List<String> linhas = new ArrayList<>();
        int i = 0;
        while (linhas.size() < maximo - 1 && i < palavras.length && cabe(palavras[i], t, t.minimo())) {
            StringBuilder linha = new StringBuilder(palavras[i++]);
            while (i < palavras.length && cabe(linha + " " + palavras[i], t, t.minimo())) {
                linha.append(' ').append(palavras[i++]);
            }
            linhas.add(linha.toString());
        }
        String resto = String.join(" ", List.of(palavras).subList(i, palavras.length));
        while (!resto.isEmpty() && !cabe(resto + RETICENCIAS, t, t.minimo())) {
            resto = resto.substring(0, resto.length() - 1).stripTrailing();
        }
        linhas.add(resto + RETICENCIAS);
        return linhas;
    }

    private static Resultado posicionar(List<String> linhas, Arte.Texto t, int tamanho, boolean cortado) {
        double alturaDaLinha = tamanho * entrelinha(t) / 100.0;
        double topo = t.lugar().y() + (t.lugar().altura() - linhas.size() * alturaDaLinha) / 2;
        // A maiúscula fica no meio da linha: as fontes têm caixas muito diferentes, a letra é o que o olho centraliza.
        double daLinhaAteABase = alturaDaLinha / 2 + t.fonte().capitular() * tamanho / 2000.0;
        List<Linha> prontas = new ArrayList<>();
        for (int i = 0; i < linhas.size(); i++) {
            prontas.add(new Linha(linhas.get(i), topo + i * alturaDaLinha + daLinhaAteABase));
        }
        return new Resultado(tamanho, List.copyOf(prontas), cortado);
    }
}
