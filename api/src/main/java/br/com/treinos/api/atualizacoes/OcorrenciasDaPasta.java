package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Predicate;

/**
 * Regras puras das ocorrências de atualização de uma pasta (plano atualizacoes-recorrentes-11-12.md, 2.3): o gerador de
 * datas, a janela dos dias com treino e a ocorrência que representa o aluno. Só aqui; o app recebe as linhas prontas.
 */
public final class OcorrenciasDaPasta {
    private OcorrenciasDaPasta() { }

    /** Distância (em dias, dos dois lados) em que uma recorrente cede a vez a outra de prioridade maior (D12, D14). */
    static final int DIAS_DE_COLISAO = 3;

    /** Item vivo da pasta como o gerador o vê; {@code validoDesde} é o dia de Brasília do {@code criado_em}. */
    public record Item(UUID id, Tipo tipo, Integer semanas, LocalDate data, LocalDate validoDesde) { }

    public record Ocorrencia(UUID itemId, int sequencia, LocalDate data) { }

    /**
     * As ocorrências desejadas da pasta. FIM: {@code (0, fim)}. DATA: {@code (0, data)} com a data no período. SEMANAS (N) e
     * MENSAL: a k-ésima ({@code k ≥ 1}) a partir do início ({@code inicio + 7·N·k} ou {@code inicio.plusMonths(k)}, que cai no
     * último dia do mês sem o dia âncora), até o fim. Recorrente não nasce antes do dia em que o item foi criado, nem em
     * {@code [fim − 3, fim]} com o FIM vivo (D14), nem a até 3 dias de uma de prioridade maior (D12: DATA, MENSAL, depois
     * SEMANAS com mais semanas). A sequência desejada da recorrente é o {@code k}; a gravada pode ser outra depois de um ciclo
     * respondido ({@code AtualizacoesDaPasta.sincronizar}).
     */
    public static List<Ocorrencia> gerar(LocalDate inicio, LocalDate fim, List<Item> itens) {
        List<Ocorrencia> fixas = new ArrayList<>();
        if (fim == null) return fixas;
        boolean comFim = false;
        for (Item i : itens) {
            if (i.tipo() == Tipo.FIM) {
                fixas.add(new Ocorrencia(i.id(), 0, fim));
                comFim = true;
            } else if (i.tipo() == Tipo.DATA && inicio != null && !i.data().isBefore(inicio) && !i.data().isAfter(fim)) {
                fixas.add(new Ocorrencia(i.id(), 0, i.data()));
            }
        }
        List<Ocorrencia> todas = new ArrayList<>(fixas);
        if (inicio == null) return todas;
        // As DATA barram dos dois lados; o FIM, só para trás (regra de cima).
        List<LocalDate> ocupadas = new ArrayList<>();
        for (Item i : itens) if (i.tipo() == Tipo.DATA) fixas.stream().filter(o -> o.itemId().equals(i.id())).forEach(o -> ocupadas.add(o.data()));
        List<Item> recorrentes = itens.stream().filter(i -> i.tipo() == Tipo.MENSAL || i.tipo() == Tipo.SEMANAS)
                .sorted(Comparator.comparingInt(OcorrenciasDaPasta::prioridade)).toList();
        for (Item i : recorrentes) {
            List<LocalDate> doItem = new ArrayList<>();
            for (int k = 1; ; k++) {
                LocalDate data = i.tipo() == Tipo.MENSAL ? inicio.plusMonths(k) : inicio.plusWeeks((long) i.semanas() * k);
                if (data.isAfter(fim)) break;
                if (i.validoDesde() != null && data.isBefore(i.validoDesde())) continue;
                if (comFim && !data.isBefore(fim.minusDays(DIAS_DE_COLISAO))) continue;
                if (ocupadas.stream().anyMatch(o -> Math.abs(ChronoUnit.DAYS.between(o, data)) <= DIAS_DE_COLISAO)) continue;
                todas.add(new Ocorrencia(i.id(), k, data));
                doItem.add(data);
            }
            ocupadas.addAll(doItem);
        }
        todas.sort(Comparator.comparing(Ocorrencia::data).thenComparing(o -> o.itemId().toString()));
        return todas;
    }

    /** Menor = mais forte: MENSAL, depois SEMANAS com mais semanas. */
    private static int prioridade(Item i) {
        return i.tipo() == Tipo.MENSAL ? 0 : 100 - i.semanas();
    }

    /**
     * Primeiro dia da janela dos dias com treino da ocorrência (D9): SEMANAS, {@code data − 7·N + 1}; MENSAL,
     * {@code data − 1 mês + 1}; FIM e DATA, o início da pasta. Nunca antes do início da pasta.
     */
    public static LocalDate inicioDaJanela(LocalDate inicioDaPasta, Tipo tipo, Integer semanas, LocalDate data) {
        LocalDate janela = switch (tipo) {
            case SEMANAS -> data.minusWeeks(semanas).plusDays(1);
            case MENSAL -> data.minusMonths(1).plusDays(1);
            case FIM, DATA -> inicioDaPasta;
        };
        return inicioDaPasta != null && (janela == null || janela.isBefore(inicioDaPasta)) ? inicioDaPasta : janela;
    }

    /**
     * A ocorrência que representa o aluno, numa regra só (D7): para o treinador, a ENVIADA mais antiga; a respondível (ABERTA
     * ou ATRASADA; a não enviada segue respondível, D11) mais antiga; só para o aluno, a REVISADA com feedback não lido mais
     * recente; o AVISO mais próximo; a ENVIADA mais recente; a NENHUMA mais próxima; a última. {@code linhas} em qualquer ordem.
     */
    public static <T> T principal(List<T> linhas, Function<T, String> fase, Function<T, LocalDate> data,
                                  Predicate<T> feedbackNaoLido, boolean paraTreinador) {
        if (linhas.isEmpty()) return null;
        Comparator<T> antiga = Comparator.comparing(data);
        List<T> ordem = linhas.stream().sorted(antiga).toList();
        Predicate<T> enviada = l -> "ENVIADA".equals(fase.apply(l));
        if (paraTreinador) {
            T e = ordem.stream().filter(enviada).findFirst().orElse(null);
            if (e != null) return e;
        }
        T respondivel = ordem.stream().filter(l -> "ABERTA".equals(fase.apply(l)) || "ATRASADA".equals(fase.apply(l))).findFirst().orElse(null);
        if (respondivel != null) return respondivel;
        if (!paraTreinador) {
            T lida = ordem.reversed().stream().filter(l -> "REVISADA".equals(fase.apply(l)) && feedbackNaoLido.test(l)).findFirst().orElse(null);
            if (lida != null) return lida;
        }
        T aviso = ordem.stream().filter(l -> "AVISO".equals(fase.apply(l))).findFirst().orElse(null);
        if (aviso != null) return aviso;
        T ultimaEnviada = ordem.reversed().stream().filter(enviada).findFirst().orElse(null);
        if (ultimaEnviada != null) return ultimaEnviada;
        T nenhuma = ordem.stream().filter(l -> "NENHUMA".equals(fase.apply(l))).findFirst().orElse(null);
        return nenhuma != null ? nenhuma : ordem.getLast();
    }
}
