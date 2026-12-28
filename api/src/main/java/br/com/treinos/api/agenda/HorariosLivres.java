package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.ReservaDtos.Excecao;
import br.com.treinos.api.agenda.ReservaDtos.Janela;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

/**
 * Os inícios que um link de reserva oferece. Regra pura, sem banco: janelas da semana no fuso do profissional, fora das
 * datas sem atendimento, a partir de {@code agora + antecedência}, até {@code diasAFrente} dias, um a cada duração +
 * intervalo, e só os que não encostam em nada ocupado (o intervalo é a folga exigida antes e depois). Quem chama junta os
 * ocupados; aqui nunca se diz por que um horário ficou de fora.
 */
final class HorariosLivres {

    /** Um trecho já tomado: {@code [inicio, fim)}. */
    record Ocupado(Instant inicio, Instant fim) { }

    private HorariosLivres() { }

    static List<Instant> calcular(ZoneId fuso, List<Janela> janelas, List<Excecao> excecoes, int duracaoMinutos,
                                  int intervaloMinutos, int antecedenciaHoras, int diasAFrente, Instant agora,
                                  List<Ocupado> ocupados) {
        Instant primeiro = agora.plus(Duration.ofHours(antecedenciaHoras));
        Duration duracao = Duration.ofMinutes(duracaoMinutos);
        Duration folga = Duration.ofMinutes(intervaloMinutos);
        LocalDate hoje = agora.atZone(fuso).toLocalDate();
        TreeSet<Instant> livres = new TreeSet<>();
        for (LocalDate dia = hoje; !dia.isAfter(hoje.plusDays(diasAFrente)); dia = dia.plusDays(1)) {
            LocalDate atual = dia;
            if (excecoes.stream().anyMatch(e -> !atual.isBefore(e.de()) && !atual.isAfter(e.ate()))) {
                continue;
            }
            for (Janela janela : janelas) {
                if (janela.dia() != dia.getDayOfWeek().getValue()) {
                    continue;
                }
                int fimDaJanela = janela.fim().toSecondOfDay() / 60;
                for (int m = janela.inicio().toSecondOfDay() / 60; m + duracaoMinutos <= fimDaJanela;
                        m += duracaoMinutos + intervaloMinutos) {
                    Instant inicio = dia.atStartOfDay().plusMinutes(m).atZone(fuso).toInstant();
                    Instant fim = inicio.plus(duracao);
                    if (!inicio.isBefore(primeiro) && ocupados.stream().noneMatch(
                            o -> o.inicio().isBefore(fim.plus(folga)) && o.fim().isAfter(inicio.minus(folga)))) {
                        livres.add(inicio);
                    }
                }
            }
        }
        return new ArrayList<>(livres);
    }
}
