package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.identidade.MemoriaDoAgente;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Casa o nome que o modelo escreveu com a biblioteca. Casa sozinho o nome igual (só a caixa pode mudar) ou, sem ele, o único igual
 * sem acento nem pontuação; ambíguo ou parecido vira candidato para a pessoa escolher, nunca troca automática.
 */
final class CasamentoDeNomes<T> {

    static final int CANDIDATOS = 3;
    private static final Set<String> VAZIAS = Set.of("a", "o", "e", "de", "da", "do", "das", "dos", "com", "sem", "no", "na", "em",
            "ao", "para", "por");

    private final Map<String, List<T>> porNome = new LinkedHashMap<>();
    private final Map<String, List<T>> porChave = new LinkedHashMap<>();

    CasamentoDeNomes(Collection<T> itens, Function<T, String> nome) {
        itens.forEach(i -> {
            porNome.computeIfAbsent(minusculas(nome.apply(i)), k -> new ArrayList<>()).add(i);
            porChave.computeIfAbsent(chave(nome.apply(i)), k -> new ArrayList<>()).add(i);
        });
    }

    private static String minusculas(String texto) {
        return texto.strip().toLowerCase(Locale.ROOT);
    }

    static String chave(String texto) {
        return MemoriaDoAgente.normalizar(texto).replaceAll("[^a-z0-9]+", " ").strip();
    }

    /** Nulo = não encontrado ou mais de um com o mesmo nome. */
    T igual(String pedido) {
        List<T> iguais = porNome.getOrDefault(minusculas(pedido), porChave.getOrDefault(chave(pedido), List.of()));
        return iguais.size() == 1 ? iguais.getFirst() : null;
    }

    /**
     * Mais de um com a mesma chave: todos eles. Senão, até {@value #CANDIDATOS} dos que dividem mais palavras com o pedido; sem
     * palavra em comum, nenhum.
     */
    List<T> parecidos(String pedido) {
        List<T> mesmaChave = porChave.getOrDefault(chave(pedido), List.of());
        if (mesmaChave.size() > 1) return mesmaChave;
        Set<String> palavras = palavras(chave(pedido));
        record Nota<T>(T item, String chave, double valor) {
        }
        return porChave.entrySet().stream()
                .flatMap(e -> e.getValue().stream().map(i -> new Nota<>(i, e.getKey(), semelhanca(palavras, palavras(e.getKey())))))
                .filter(n -> n.valor() > 0)
                .sorted(Comparator.comparingDouble((Nota<T> n) -> -n.valor()).thenComparingInt(n -> n.chave().length())
                        .thenComparing(Nota::chave))
                .limit(CANDIDATOS).map(Nota::item).toList();
    }

    private static Set<String> palavras(String chave) {
        return Arrays.stream(chave.split(" ")).filter(p -> !p.isEmpty() && !VAZIAS.contains(p)).collect(Collectors.toSet());
    }

    private static double semelhanca(Set<String> a, Set<String> b) {
        Set<String> comuns = new HashSet<>(a);
        comuns.retainAll(b);
        return comuns.isEmpty() ? 0 : (double) comuns.size() / (a.size() + b.size() - comuns.size());
    }
}
