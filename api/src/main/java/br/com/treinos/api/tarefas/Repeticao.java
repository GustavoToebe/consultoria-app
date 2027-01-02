package br.com.treinos.api.tarefas;

import br.com.treinos.api.agenda.RepeticaoDeCompromisso;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Set;

/** De quanto em quanto a tarefa volta. As datas seguem a agenda: o mês sem o dia é pulado, sem puxar o 31 para o 30. */
public enum Repeticao {
    NUNCA, DIARIA, SEMANAL, MENSAL;

    /** A primeira data da sequência de {@code data} que fica depois dela e de {@code hoje}: concluir atrasada não gera fila. */
    LocalDate proxima(LocalDate data, Set<DayOfWeek> dias, LocalDate hoje) {
        LocalDate proxima = data;
        do {
            proxima = switch (this) {
                case DIARIA -> proxima.plusDays(1);
                case SEMANAL -> RepeticaoDeCompromisso.proximoDiaEscolhido(proxima, dias);
                case MENSAL -> RepeticaoDeCompromisso.mesmoDiaDoMes(proxima);
                case NUNCA -> throw new IllegalStateException("Tarefa sem repetição não tem próxima data.");
            };
        } while (!proxima.isAfter(hoje));
        return proxima;
    }
}
