package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Calculo.Fatos;
import br.com.treinos.api.gamificacao.regras.Calculo.Lancamento;
import br.com.treinos.api.gamificacao.regras.Calculo.Periodo;
import br.com.treinos.api.gamificacao.regras.Calculo.Recorde;
import br.com.treinos.api.gamificacao.regras.Calculo.SemanaDaVersao;
import br.com.treinos.api.gamificacao.regras.Calculo.Treino;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Temporada;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** As datas das temporadas e o XP por semana (plano {@code temporadas}), sem banco. */
class CalculoDaTemporadaTest {

    private static final LocalDate SEGUNDA = Temporada.INICIO;
    private static final List<UUID> SESSOES = Stream.generate(UUID::randomUUID).limit(6).toList();

    /** Versão com {@code n} sessões de dia fixo (meta {@code n}). */
    private static List<SemanaDaVersao> fixas(int n) {
        Set<UUID> sessoes = Set.copyOf(SESSOES.subList(0, n));
        return List.of(new SemanaDaVersao(sessoes, sessoes));
    }

    private static Treino treino(UUID versao, int dia, String resultado) {
        return new Treino(SEGUNDA.plusDays(dia), resultado, versao, SESSOES.get(dia % 6));
    }

    private static List<Treino> dias(UUID versao, int n) {
        return IntStream.range(0, n).mapToObj(d -> treino(versao, d, "COMPLETA")).toList();
    }

    private static List<Lancamento> calcular(List<Treino> treinos, Map<UUID, List<SemanaDaVersao>> versoes, List<Periodo> planos,
                                             List<Recorde> recordes) {
        return Calculo.daTemporada(new Fatos(treinos, versoes, planos, recordes, List.of(), List.of(), List.of(), List.of(),
                List.of(), List.of(), null, List.of(), List.of()));
    }

    private static int soma(List<Lancamento> lancamentos, String origem) {
        return lancamentos.stream().filter(l -> l.origem().equals(origem)).mapToInt(Lancamento::pontos).sum();
    }

    private static Periodo publicada(UUID versao, int dia) {
        return new Periodo(SEGUNDA.plusDays(dia), null, versao, SEGUNDA.plusDays(dia));
    }

    @Test
    void asQuatroDe2027EAViradaDeDomingoParaSegundaEmBrasilia() {
        List<Temporada> todas = Temporada.ate(LocalDate.of(2028, 1, 3));
        assertThat(todas).extracting(Temporada::codigo).containsExactly(20260, 20271, 20272, 20273, 20274, 20281);
        assertThat(todas).extracting(Temporada::inicio).containsExactly(null, LocalDate.of(2027, 1, 4), LocalDate.of(2027, 4, 5),
                LocalDate.of(2027, 7, 5), LocalDate.of(2027, 10, 4), LocalDate.of(2028, 1, 3));
        assertThat(todas).extracting(Temporada::fim).startsWith(LocalDate.of(2027, 1, 3), LocalDate.of(2027, 4, 4),
                LocalDate.of(2027, 7, 4), LocalDate.of(2027, 10, 3), LocalDate.of(2028, 1, 2));
        assertThat(todas.get(1).nome()).isEqualTo("Temporada 1 · 2027");
        todas.forEach(t -> assertThat(Temporada.de(t.codigo())).isEqualTo(t));
        assertThat(todas.get(1).anterior()).isEqualTo(Temporada.PRE);
        assertThat(todas.get(2).anterior()).isEqualTo(todas.get(1));

        // Domingo 23h59 e segunda 0h em Brasília (UTC-3).
        assertThat(Temporada.em(Instant.parse("2027-01-04T02:59:59Z"))).isEqualTo(Temporada.PRE);
        assertThat(Temporada.em(Instant.parse("2027-01-04T03:00:00Z")).codigo()).isEqualTo(20271);
        assertThat(Temporada.em(Instant.parse("2027-04-05T02:59:59Z")).codigo()).isEqualTo(20271);
        assertThat(Temporada.em(Instant.parse("2027-04-05T03:00:00Z")).codigo()).isEqualTo(20272);
        // 72 h depois do fim: a primeira fecha na quinta, 08/04, à 0h.
        assertThat(todas.get(1).encerrada(Instant.parse("2027-04-08T02:59:59Z"))).isFalse();
        assertThat(todas.get(1).encerrada(Instant.parse("2027-04-08T03:00:00Z"))).isTrue();
    }

    @Test
    void tresDeTresESeisDeSeisRendemOMesmo() {
        UUID tres = UUID.randomUUID();
        UUID seis = UUID.randomUUID();
        var deTres = calcular(dias(tres, 3), Map.of(tres, fixas(3)), List.of(), List.of());
        var deSeis = calcular(dias(seis, 6), Map.of(seis, fixas(6)), List.of(), List.of());

        assertThat(deTres.stream().filter(l -> l.origem().equals("TREINO")).map(Lancamento::pontos)).containsExactly(23, 24, 23);
        assertThat(soma(deTres, "TREINO")).isEqualTo(70).isEqualTo(soma(deSeis, "TREINO"));
        assertThat(soma(deTres, "SEMANA")).isEqualTo(20).isEqualTo(soma(deSeis, "SEMANA"));
    }

    @Test
    void alemDaMetaNaoSomaEParcialValeMetade() {
        UUID duas = UUID.randomUUID();
        var sobrando = calcular(dias(duas, 5), Map.of(duas, fixas(2)), List.of(), List.of());
        assertThat(soma(sobrando, "TREINO")).isEqualTo(70);
        assertThat(sobrando).filteredOn(l -> l.origem().equals("TREINO")).hasSize(2);

        // 1,5 de 2: round(52,5) = 53.
        var parcial = calcular(List.of(treino(duas, 0, "COMPLETA"), treino(duas, 1, "PARCIAL")), Map.of(duas, fixas(2)), List.of(),
                List.of());
        assertThat(soma(parcial, "TREINO")).isEqualTo(53);
    }

    @Test
    void planoTrocadoNoMeioDaSemanaValeAMenorMeta() {
        UUID cinco = UUID.randomUUID();
        UUID tres = UUID.randomUUID();
        // Sem dia fixo: a meta é a quantidade de sessões.
        Map<UUID, List<SemanaDaVersao>> versoes = Map.of(cinco,
                List.of(new SemanaDaVersao(Set.copyOf(SESSOES.subList(0, 5)), Set.of())), tres,
                List.of(new SemanaDaVersao(Set.copyOf(SESSOES.subList(0, 3)), Set.of())));
        List<Periodo> planos = List.of(publicada(cinco, -7), publicada(tres, 2));

        assertThat(soma(calcular(dias(cinco, 2), versoes, planos, List.of()), "TREINO")).isEqualTo(47);
        var cumprida = calcular(dias(cinco, 3), versoes, planos, List.of());
        assertThat(soma(cumprida, "TREINO")).isEqualTo(70);
        assertThat(soma(cumprida, "SEMANA")).isEqualTo(20);
        // A troca só na semana seguinte não mexe nesta.
        assertThat(soma(calcular(dias(cinco, 3), versoes, List.of(publicada(cinco, -7), publicada(tres, 7)), List.of()), "TREINO"))
                .isEqualTo(42);
    }

    @Test
    void duasSessoesNoMesmoDiaDaSemanaContamUmNaMeta() {
        UUID tres = UUID.randomUUID();
        Set<UUID> sessoes = Set.copyOf(SESSOES.subList(0, 3));
        var treinos = List.of(new Treino(SEGUNDA, "COMPLETA", tres, SESSOES.get(0)),
                new Treino(SEGUNDA, "COMPLETA", tres, SESSOES.get(1)), new Treino(SEGUNDA.plusDays(3), "COMPLETA", tres, SESSOES.get(2)));

        var semana = calcular(treinos, Map.of(tres, List.of(new SemanaDaVersao(sessoes, sessoes, 2))), List.of(), List.of());

        assertThat(soma(semana, "TREINO")).isEqualTo(70);
        assertThat(soma(semana, "SEMANA")).isEqualTo(20);
    }

    @Test
    void trocaDePlanoComDiaFixoNoMeioDaSemanaNaoTiraASemanaCumprida() {
        UUID antiga = UUID.randomUUID();
        UUID nova = UUID.randomUUID();
        Set<UUID> outras = Set.copyOf(SESSOES.subList(3, 6));
        Map<UUID, List<SemanaDaVersao>> versoes = Map.of(antiga, fixas(3), nova, List.of(new SemanaDaVersao(outras, outras)));
        List<Periodo> planos = List.of(publicada(antiga, -7), publicada(nova, 2));
        var dois = dias(antiga, 2);
        var tres = Stream.concat(dois.stream(), Stream.of(new Treino(SEGUNDA.plusDays(2), "COMPLETA", nova, SESSOES.get(3)))).toList();

        assertThat(soma(calcular(dois, versoes, planos, List.of()), "SEMANA")).isZero();
        var cumprida = calcular(tres, versoes, planos, List.of());
        assertThat(soma(cumprida, "TREINO")).isEqualTo(70);
        assertThat(soma(cumprida, "SEMANA")).isEqualTo(20);
    }

    @Test
    void semanaSemPlanoUsaAMetaDoUltimo() {
        UUID tres = UUID.randomUUID();
        UUID vazia = UUID.randomUUID();
        Map<UUID, List<SemanaDaVersao>> versoes = Map.of(tres, fixas(3), vazia, List.of(new SemanaDaVersao(Set.of(), Set.of())));
        // A versão em uso não tem treino nenhum: vale a meta do plano anterior.
        var lancamentos = calcular(dias(vazia, 3), versoes, List.of(publicada(tres, -30), publicada(vazia, -10)), List.of());

        assertThat(soma(lancamentos, "TREINO")).isEqualTo(70);
    }

    @Test
    void quemEntraNoMeioSomaSoOQueFezEOAntesNaoEntra() {
        UUID duas = UUID.randomUUID();
        List<Treino> treinos = new ArrayList<>(List.of(new Treino(SEGUNDA.minusDays(1), "COMPLETA", duas, SESSOES.get(0))));
        treinos.add(treino(duas, 35, "COMPLETA"));

        var lancamentos = calcular(treinos, Map.of(duas, fixas(2)), List.of(), List.of(new Recorde(SEGUNDA.minusDays(1), "a")));

        assertThat(lancamentos).extracting(Lancamento::data).containsOnly(SEGUNDA.plusDays(35));
        assertThat(soma(lancamentos, "TREINO")).isEqualTo(35);
        assertThat(soma(lancamentos, "SEMANA")).isZero();
    }

    @Test
    void recordeValeCincoEDoisPorSemana() {
        UUID uma = UUID.randomUUID();
        List<Recorde> recordes = List.of(new Recorde(SEGUNDA, "a"), new Recorde(SEGUNDA.plusDays(1), "b"),
                new Recorde(SEGUNDA.plusDays(2), "c"), new Recorde(SEGUNDA.plusWeeks(1), "a"));

        var lancamentos = calcular(List.of(), Map.of(uma, fixas(1)), List.of(), recordes);

        assertThat(soma(lancamentos, "RECORDE")).isEqualTo(15);
        assertThat(lancamentos).extracting(Lancamento::chave)
                .containsExactly("RECORDE:2027-01-04:a", "RECORDE:2027-01-05:b", "RECORDE:2027-01-11:a");
    }

    @Test
    void asPatentesDaTemporadaTemTresDivisoesIguais() {
        assertThat(Stream.of(Patente.values()).map(p -> p.degraus(Patente.Escala.TEMPORADA).getFirst().xp()))
                .containsExactly(0L, 150L, 325L, 500L, 675L, 850L, 1000L, 1150L);
        Patente.Posto posto = Patente.de(208, Patente.Escala.TEMPORADA);
        assertThat(posto.patente()).isEqualTo(Patente.BRONZE);
        assertThat(posto.divisao()).isEqualTo(2);
        assertThat(Patente.de(1150, Patente.Escala.TEMPORADA).patente()).isEqualTo(Patente.LENDA);
        assertThat(Patente.de(1150, Patente.Escala.PERMANENTE).patente()).isEqualTo(Patente.PRATA);
    }
}
