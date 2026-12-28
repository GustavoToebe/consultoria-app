package br.com.treinos.api.gamificacao.regras;

import br.com.treinos.api.web.Fuso;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

/**
 * As temporadas (plano {@code temporadas}), iguais para todas as consultorias. É o único lugar com as datas: 13 semanas de segunda
 * a domingo, emendadas a partir de 04/01/2027, em Brasília. Antes disso vale a regra permanente, e o que foi feito até ali vira a
 * {@link #PRE}. {@code codigo} = ano × 10 + número, crescente no tempo.
 *
 * @param inicio nulo só na Pré-temporada
 */
public record Temporada(int codigo, String nome, LocalDate inicio, LocalDate fim) {

    public static final LocalDate INICIO = LocalDate.of(2027, 1, 4);
    private static final int DIAS = 13 * 7;
    /** Quanto o resultado espera, depois do fim, pelo treino feito sem internet: 72 h. */
    private static final Duration TOLERANCIA = Duration.ofDays(3);
    public static final Temporada PRE = new Temporada(20260, "Pré-temporada 2026", null, INICIO.minusDays(1));

    public static Temporada em(LocalDate dia) {
        if (dia.isBefore(INICIO)) {
            return PRE;
        }
        return numerada((int) (ChronoUnit.DAYS.between(INICIO, dia) / DIAS));
    }

    public static Temporada em(Instant agora) {
        return em(LocalDate.ofInstant(agora, Fuso.BRASILIA));
    }

    private static Temporada numerada(int indice) {
        int ano = INICIO.getYear() + indice / 4;
        int numero = indice % 4 + 1;
        LocalDate inicio = INICIO.plusDays((long) indice * DIAS);
        return new Temporada(ano * 10 + numero, "Temporada " + numero + " · " + ano, inicio, inicio.plusDays(DIAS - 1L));
    }

    /** Da Pré-temporada até a que contém {@code dia}, em ordem. */
    public static List<Temporada> ate(LocalDate dia) {
        List<Temporada> todas = new ArrayList<>(List.of(PRE));
        for (int i = 0; !INICIO.plusDays((long) i * DIAS).isAfter(dia); i++) {
            todas.add(numerada(i));
        }
        return todas;
    }

    /** A de um código gravado no histórico. */
    public static Temporada de(int codigo) {
        return codigo == PRE.codigo ? PRE : numerada((codigo / 10 - INICIO.getYear()) * 4 + codigo % 10 - 1);
    }

    public boolean ehPre() {
        return inicio == null;
    }

    /** A anterior; nulo na Pré-temporada. */
    public Temporada anterior() {
        return ehPre() ? null : em(inicio.minusDays(1));
    }

    /** A da temporada numerada; a Pré-temporada é a regra permanente. */
    public Patente.Escala escala() {
        return ehPre() ? Patente.Escala.PERMANENTE : Patente.Escala.TEMPORADA;
    }

    public Instant fechamento() {
        return fim.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant().plus(TOLERANCIA);
    }

    public boolean encerrada(Instant agora) {
        return !agora.isBefore(fechamento());
    }

    public boolean contem(LocalDate dia) {
        return (inicio == null || !dia.isBefore(inicio)) && !dia.isAfter(fim);
    }

    /** 0 no último dia. */
    public int diasRestantes(LocalDate hoje) {
        return (int) ChronoUnit.DAYS.between(hoje, fim);
    }
}
