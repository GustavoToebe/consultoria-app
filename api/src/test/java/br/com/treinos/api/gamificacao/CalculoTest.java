package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Calculo.CardioAPe;
import br.com.treinos.api.gamificacao.regras.Calculo.Ciclo;
import br.com.treinos.api.gamificacao.regras.Calculo.Fatos;
import br.com.treinos.api.gamificacao.regras.Calculo.Periodo;
import br.com.treinos.api.gamificacao.regras.Calculo.Recorde;
import br.com.treinos.api.gamificacao.regras.Calculo.Resultado;
import br.com.treinos.api.gamificacao.regras.Calculo.SemanaDaVersao;
import br.com.treinos.api.gamificacao.regras.Calculo.Treino;
import br.com.treinos.api.gamificacao.regras.Criterio;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Patente;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

/** Regras puras da gamificação. Só dados inventados. */
class CalculoTest {

    private static final LocalDate SEGUNDA = LocalDate.of(2024, 3, 4);
    private static final UUID VERSAO = UUID.randomUUID();
    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();

    private static Treino treino(LocalDate dia) {
        return new Treino(dia, "COMPLETA", VERSAO, A);
    }

    private static List<LocalDate> dias(int n) {
        return IntStream.range(0, n).mapToObj(SEGUNDA::plusDays).toList();
    }

    private static final class Montagem {
        List<Treino> treinos = new ArrayList<>();
        Map<UUID, List<SemanaDaVersao>> versoes = Map.of(VERSAO, List.of(new SemanaDaVersao(Set.of(A), Set.of())));
        List<Periodo> planos = new ArrayList<>(List.of(new Periodo(SEGUNDA.minusYears(1), null)));
        List<Recorde> recordes = new ArrayList<>();
        List<LocalDate> series = List.of();
        List<LocalDate> mobilidade = List.of();
        List<LocalDate> dieta = List.of();
        List<LocalDate> agua = List.of();
        List<Ciclo> ciclos = new ArrayList<>();
        List<LocalDate> atualizacoes = List.of();
        LocalDate publicacao;
        List<LocalDate> enquetes = List.of();
        List<CardioAPe> cardios = List.of();

        Fatos fatos() {
            return new Fatos(treinos, versoes, planos, recordes, series, mobilidade, dieta, agua, ciclos,
                    atualizacoes, publicacao, enquetes, cardios);
        }

        Resultado calcular(LocalDate hoje) {
            return Calculo.calcular(fatos(), hoje);
        }
    }

    /** Monta o histórico em que o contador do critério chega exatamente a {@code n}. */
    private static Resultado com(Criterio criterio, int n) {
        Montagem m = new Montagem();
        LocalDate hoje = SEGUNDA.plusYears(5);
        switch (criterio) {
            case DIAS_DE_TREINO -> dias(n).forEach(d -> m.treinos.add(treino(d)));
            case SEQUENCIA, SEMANAS_CUMPRIDAS -> {
                for (int i = 0; i < n; i++) {
                    m.treinos.add(treino(SEGUNDA.plusWeeks(i)));
                }
                hoje = SEGUNDA.plusWeeks(Math.max(0, n - 1));
            }
            case DIAS_DE_RECORDE -> dias(n).forEach(d -> m.recordes.add(new Recorde(d, "supino")));
            case SERIES -> m.series = IntStream.range(0, n).mapToObj(i -> SEGUNDA).toList();
            case DIAS_DE_MOBILIDADE -> m.mobilidade = dias(n);
            case DIAS_DE_DIETA -> m.dieta = dias(n);
            case DIAS_DE_AGUA -> m.agua = dias(n);
            case ATUALIZACOES_NO_PRAZO -> m.atualizacoes = dias(n);
            case ENQUETES -> m.enquetes = dias(n);
            case KM_NUM_CARDIO -> m.cardios = List.of(new CardioAPe(SEGUNDA, n * 1000));
            case KM_DE_CARDIO -> m.cardios = dias(n).stream().map(d -> new CardioAPe(d, 1000)).toList();
            case PUBLICACOES -> m.publicacao = n > 0 ? SEGUNDA : null;
            case CICLOS_FECHADOS -> {
                for (int i = 0; i < n; i++) {
                    LocalDate semana = SEGUNDA.plusWeeks(i);
                    m.treinos.add(treino(semana));
                    m.ciclos.add(new Ciclo(semana, semana.plusDays(6), semana.plusDays(6)));
                }
            }
            case MESES_DE_CASA -> {
                m.treinos.add(treino(SEGUNDA));
                m.treinos.add(treino(SEGUNDA.plusMonths(n + 1L).minusDays(1)));
            }
            case VOLTOU -> {
                m.treinos.add(treino(SEGUNDA));
                m.treinos.add(treino(SEGUNDA.plusDays(n > 0 ? 21 : 20)));
            }
            case VIRADA -> m.treinos.add(treino(LocalDate.of(2024, 12, n > 0 ? 31 : 30)));
            case ANO_INTEIRO -> {
                for (int mes = 1; mes <= (n > 0 ? 12 : 11); mes++) {
                    m.treinos.add(treino(LocalDate.of(2024, mes, 10)));
                }
            }
        }
        return m.calcular(hoje);
    }

    @ParameterizedTest
    @EnumSource(Emblema.class)
    void cadaEmblemaTemComoSerGanhoENaoSaiAntes(Emblema emblema) {
        assertThat(com(emblema.criterio(), emblema.alvo()).ganhoEm(emblema)).isNotNull();
        assertThat(com(emblema.criterio(), emblema.alvo() - 1).ganhoEm(emblema)).isNull();
    }

    @Test
    void cardioContaOMaiorRegistroEASomaSemDarXpNemSemana() {
        Montagem m = new Montagem();
        m.cardios = List.of(new CardioAPe(SEGUNDA.plusDays(1), 4999), new CardioAPe(SEGUNDA, 4999));
        Resultado r = m.calcular(SEGUNDA.plusDays(1));
        assertThat(r.ganhoEm(Emblema.CARDIO_5K)).isNull();
        assertThat(r.progresso(Emblema.CARDIO_5K)).isEqualTo(4);
        assertThat(r.progresso(Emblema.CARDIO_100KM)).isEqualTo(9); // os metros somam antes de virar km
        assertThat(r.lancamentos()).isEmpty();
        assertThat(r.sequencia().atual()).isZero();
        assertThat(Calculo.daTemporada(m.fatos())).isEmpty();
        assertThat(List.of(Emblema.CARDIO_5K, Emblema.CARDIO_10K, Emblema.CARDIO_100KM)).allSatisfy(e -> assertThat(e.xp()).isZero());
    }

    @Test
    void catalogoTem57ESomaOXpDoPlano() {
        assertThat(Emblema.values()).hasSize(57);
        assertThat(java.util.Arrays.stream(Emblema.values()).mapToInt(Emblema::xp).sum()).isEqualTo(2530);
    }

    @Test
    void patentesEDivisoes() {
        assertThat(Patente.de(0, Patente.Escala.PERMANENTE)).isEqualTo(new Patente.Posto(Patente.FERRO, 3, 0, 80L));
        assertThat(Patente.de(249, Patente.Escala.PERMANENTE)).isEqualTo(new Patente.Posto(Patente.FERRO, 1, 160, 250L));
        assertThat(Patente.de(250, Patente.Escala.PERMANENTE)).isEqualTo(new Patente.Posto(Patente.BRONZE, 3, 250, 410L));
        assertThat(Patente.de(11999, Patente.Escala.PERMANENTE)).isEqualTo(new Patente.Posto(Patente.MESTRE, 1, 10660, 12000L));
        assertThat(Patente.de(50_000, Patente.Escala.PERMANENTE)).isEqualTo(new Patente.Posto(Patente.LENDA, null, 12000, null));
    }

    @Test
    void treinoContaOMelhorDoDiaERecordeValeDoisPorDia() {
        Montagem m = new Montagem();
        m.treinos.add(new Treino(SEGUNDA, "PARCIAL", VERSAO, A));
        m.treinos.add(new Treino(SEGUNDA, "COMPLETA", VERSAO, B));
        List.of("a", "b", "c", "a").forEach(e -> m.recordes.add(new Recorde(SEGUNDA, e)));

        var porOrigem = m.calcular(SEGUNDA).lancamentos().stream().collect(java.util.stream.Collectors.groupingBy(
                Calculo.Lancamento::origem, java.util.stream.Collectors.summingInt(Calculo.Lancamento::pontos)));

        assertThat(porOrigem).containsEntry("TREINO", 10).containsEntry("RECORDE", 30).containsEntry("SEMANA", 20);
    }

    @Test
    void semanaCumpridaComDiaFixoPedeTodosESemDiaFixoPedeOsDiasAteCinco() {
        Montagem m = new Montagem();
        m.versoes = Map.of(VERSAO, List.of(new SemanaDaVersao(Set.of(A, B), Set.of(A, B))));
        m.treinos.add(treino(SEGUNDA));
        assertThat(m.calcular(SEGUNDA).ganhoEm(Emblema.SEMANAS_1)).isNull();
        m.treinos.add(new Treino(SEGUNDA.plusDays(5), "PARCIAL", VERSAO, B));
        assertThat(m.calcular(SEGUNDA.plusDays(5)).ganhoEm(Emblema.SEMANAS_1)).isEqualTo(SEGUNDA.plusDays(5));

        Montagem livre = new Montagem();
        Set<UUID> sete = IntStream.range(0, 7).mapToObj(i -> UUID.randomUUID()).collect(java.util.stream.Collectors.toSet());
        livre.versoes = Map.of(VERSAO, List.of(new SemanaDaVersao(sete, Set.of())));
        dias(4).forEach(d -> livre.treinos.add(treino(d)));
        assertThat(livre.calcular(SEGUNDA.plusDays(6)).ganhoEm(Emblema.SEMANAS_1)).isNull();
        livre.treinos.add(treino(SEGUNDA.plusDays(4)));
        assertThat(livre.calcular(SEGUNDA.plusDays(6)).ganhoEm(Emblema.SEMANAS_1)).isEqualTo(SEGUNDA.plusDays(4));
    }

    @Test
    void sequenciaUsaFolgaIgnoraSemanaSemPlanoENaoQuebraNaSemanaEmAndamento() {
        Montagem m = new Montagem();
        for (int i = 0; i < 8; i++) {
            m.treinos.add(treino(SEGUNDA.plusWeeks(i)));
        }
        // Semana 9 vazia (gasta a folga), 10 treinada.
        m.treinos.add(treino(SEGUNDA.plusWeeks(9)));
        assertThat(m.calcular(SEGUNDA.plusWeeks(10)).sequencia()).isEqualTo(new Calculo.Sequencia(9, 9, 0));
        // Mais duas vazias sem folga: zera, mas a maior fica.
        assertThat(m.calcular(SEGUNDA.plusWeeks(12)).sequencia()).isEqualTo(new Calculo.Sequencia(0, 9, 0));

        Montagem semPlano = new Montagem();
        semPlano.planos = List.of(new Periodo(SEGUNDA, SEGUNDA.plusDays(6)), new Periodo(SEGUNDA.plusWeeks(5), null));
        semPlano.treinos.add(treino(SEGUNDA));
        semPlano.treinos.add(treino(SEGUNDA.plusWeeks(5)));
        assertThat(semPlano.calcular(SEGUNDA.plusWeeks(5)).sequencia().atual()).isEqualTo(2);
    }

    @Test
    void cicloSoFechaComOitentaPorCentoDasSemanas() {
        Montagem m = new Montagem();
        for (int i = 0; i < 3; i++) {
            m.treinos.add(treino(SEGUNDA.plusWeeks(i)));
        }
        LocalDate fim = SEGUNDA.plusWeeks(4).plusDays(6);
        m.ciclos.add(new Ciclo(SEGUNDA, fim, fim));
        assertThat(m.calcular(fim).ganhoEm(Emblema.CICLOS_1)).isNull();
        m.treinos.add(treino(SEGUNDA.plusWeeks(3)));
        assertThat(m.calcular(fim).ganhoEm(Emblema.CICLOS_1)).isEqualTo(fim);
    }
}
