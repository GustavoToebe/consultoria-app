package br.com.treinos.api.treino;

import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
import br.com.treinos.api.treino.ConteudoTreino.Semana;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.web.VideoUrls;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Perfil de resistência prescrito (docs/planos/perfil-de-resistencia.md): formato, regras de publicação e cópias. */
class PerfilDeResistenciaTest {

    private static final PerfilPrescrito SETENTA_TRINTA = divisao(70, 0, 30);
    private final ValidadorTreino validador = new ValidadorTreino(new VideoUrls(List.of("youtube.com")));
    private final JsonMapper json = JsonMapper.builder().build();

    private static PerfilPrescrito divisao(Integer alongado, Integer meio, Integer encurtado) {
        return new PerfilPrescrito(List.of(new PontoDaDivisao("Alongado", alongado), new PontoDaDivisao("Meio", meio),
                new PontoDaDivisao("Encurtado", encurtado)), null, null);
    }

    private static Serie serie() {
        return Serie.de(UUID.randomUUID(), "WORKING", 6, 8, Carga.de("CARGA_TRABALHO"));
    }

    private static ExercicioPlano exercicio(String modalidade, Serie... series) {
        return new ExercicioPlano(UUID.randomUUID(), null, "Remada", modalidade, null, null, true, "kg", List.of(series));
    }

    private static Sessao sessao(ExercicioPlano e) {
        return new Sessao(UUID.randomUUID(), "Treino A", 1, "TREINO", null, null, null, List.of(e));
    }

    private List<String> erros(ExercicioPlano e) {
        return validador.validar(new ConteudoTreino(null, null, List.of(sessao(e))), null, null).erros().stream()
                .map(p -> p.caminho().replace("sessoes[0].exercicios[0].", "")).toList();
    }

    @Test
    void somaPrecisaDarCemEPontoComZeroVale() {
        assertThat(SETENTA_TRINTA.problemas()).isEmpty();
        assertThat(divisao(70, null, 30).problemas()).isEmpty();
        assertThat(divisao(33, 33, 34).problemas()).isEmpty();
        assertThat(divisao(70, 0, 20).problemas()).containsOnlyKeys("divisao");
        assertThat(divisao(70, 40, 0).problemas()).containsOnlyKeys("divisao");
        assertThat(divisao(null, null, null).problemas()).containsOnlyKeys("divisao");
        assertThat(divisao(110, -10, 0).problemas()).containsKeys("divisao[0].percentual", "divisao[1].percentual");
    }

    @Test
    void nomesLivresMasPreenchidosESemRepetir() {
        var livre = new PerfilPrescrito(List.of(new PontoDaDivisao("Base", 50), new PontoDaDivisao("Topo", 50)), null, null);
        assertThat(livre.problemas()).isEmpty();
        var ruim = new PerfilPrescrito(List.of(new PontoDaDivisao(" ", 50), new PontoDaDivisao("Meio", 25),
                new PontoDaDivisao("meio", 25)), null, null);
        assertThat(ruim.problemas()).containsOnlyKeys("divisao[0].nome", "divisao[2].nome");
    }

    @Test
    void limitesDeTamanhoValemSemBeanValidation() {
        assertThat(new PerfilPrescrito(null, "a".repeat(21), "r".repeat(121)).problemas()).containsOnlyKeys("alavanca", "recado");
        assertThat(new PerfilPrescrito(List.of(new PontoDaDivisao("n".repeat(21), 100)), null, null).problemas())
                .containsOnlyKeys("divisao[0].nome");
        assertThat(new PerfilPrescrito(java.util.Collections.nCopies(7, new PontoDaDivisao("x", 0)), null, null).problemas())
                .containsOnlyKeys("divisao");
        assertThat(new PerfilPrescrito(java.util.Arrays.asList(new PontoDaDivisao("x", 100), null), null, null).problemas())
                .containsOnlyKeys("divisao[1].nome");
    }

    @Test
    void alavancaERecadoSaoIndependentesDaDivisao() {
        assertThat(new PerfilPrescrito(null, "3", null).problemas()).isEmpty();
        assertThat(new PerfilPrescrito(null, "3", "o suporte de cima é o alongado").problemas()).isEmpty();
        assertThat(new PerfilPrescrito(null, "  ", null).problemas()).containsOnlyKeys("alavanca");
    }

    @Test
    void publicacaoApontaOCaminhoNoExercicioENaSerie() {
        assertThat(erros(exercicio("MAQUINA", serie()).comPerfil(SETENTA_TRINTA))).isEmpty();
        assertThat(erros(exercicio("MAQUINA", serie().comPerfil(SETENTA_TRINTA), serie()))).isEmpty();
        assertThat(erros(exercicio("MAQUINA", serie()).comPerfil(divisao(70, 0, 0)))).containsExactly("perfilDeResistencia.divisao");
        assertThat(erros(exercicio("MAQUINA", serie(), serie().comPerfil(divisao(70, 0, 0)))))
                .containsExactly("series[1].perfilDeResistencia.divisao");
        assertThat(erros(exercicio("CARDIO", serie()).comPerfil(SETENTA_TRINTA))).contains("perfilDeResistencia");
    }

    @Test
    void copiasEMudancasMantemOCampo() {
        PerfilPrescrito daSerie = new PerfilPrescrito(null, "2", null);
        Serie s = serie().comPerfil(daSerie);
        assertThat(List.of(s.comUid(UUID.randomUUID()), s.comTipo("X"), s.comReps(1, 2), s.comAmrap(true),
                s.comCarga(null), s.comEsforco(null), s.comDescanso(30), s.comTecnica(null), s.comCardio(null),
                s.comAlvoExtra("a"))).allSatisfy(x -> assertThat(x.perfilDeResistencia()).isEqualTo(daSerie));
        ExercicioPlano e = exercicio("MAQUINA", s).comPerfil(SETENTA_TRINTA);
        assertThat(List.of(e.comSeries(UUID.randomUUID(), e.series()), e.comGrupoUid(null), e.comEquipamento("x"),
                e.comAlternativas(null), e.comObservacao("o"), e.comNome("n")))
                .allSatisfy(x -> assertThat(x.perfilDeResistencia()).isEqualTo(SETENTA_TRINTA));
        ConteudoTreino semanas = new ConteudoTreino(null, null, List.of(), null,
                List.of(new Semana(List.of(sessao(e))), new Semana(List.of(sessao(e)))));
        assertThat(semanas.comUidsNovos().todasAsSessoes()).allSatisfy(x -> {
            ExercicioPlano copia = x.exercicios().getFirst();
            assertThat(copia.perfilDeResistencia()).isEqualTo(SETENTA_TRINTA);
            assertThat(copia.series().getFirst().perfilDeResistencia()).isEqualTo(daSerie);
        });
        assertThat(semanas.semPerfilDeResistencia().todasAsSessoes()).allSatisfy(x -> {
            assertThat(x.exercicios().getFirst().perfilDeResistencia()).isNull();
            assertThat(x.exercicios().getFirst().series().getFirst().perfilDeResistencia()).isNull();
        });
    }

    @Test
    void jsonSemOCampoNaoGanhaAChaveEComOCampoVaiEVolta() {
        ConteudoTreino antigo = new ConteudoTreino(null, null, List.of(sessao(exercicio("MAQUINA", serie()))));
        String texto = json.writeValueAsString(antigo);
        assertThat(texto).doesNotContain("perfilDeResistencia");
        assertThat(json.readValue(texto, ConteudoTreino.class)).isEqualTo(antigo);
        ConteudoTreino novo = antigo.comExercicios(e -> e.comPerfil(SETENTA_TRINTA));
        String comCampo = json.writeValueAsString(novo);
        assertThat(comCampo).contains("\"perfilDeResistencia\":{\"divisao\":[{\"nome\":\"Alongado\",\"percentual\":70}")
                .doesNotContain("\"alavanca\"", "\"recado\"");
        assertThat(json.readValue(comCampo, ConteudoTreino.class)).isEqualTo(novo);
    }
}
