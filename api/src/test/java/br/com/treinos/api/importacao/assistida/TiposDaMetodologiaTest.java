package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.TipoDeSerie;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Sem Spring, sem banco: só a troca do tipo da série pelo código da metodologia. */
class TiposDaMetodologiaTest {

    private static final ConfiguracaoConsultoria PADRAO = ConfiguracaoConsultoria.padrao();

    private static ConteudoTreino treino(String... tipos) {
        List<Serie> series = new ArrayList<>();
        for (String t : tipos) {
            series.add(Serie.de(UUID.randomUUID(), t, 3, 5, ConteudoTreino.Carga.de(ConteudoTreino.NENHUMA)));
        }
        ExercicioPlano ex = new ExercicioPlano(UUID.randomUUID(), null, "Supino", "MUSCULACAO", null, "obs", true, "kg",
                series);
        return new ConteudoTreino("obj", "orient",
                List.of(new Sessao(UUID.randomUUID(), "A", 1, ConteudoTreino.TREINO, null, null, null, List.of(ex))));
    }

    private static List<String> tipos(ConteudoTreino t) {
        return t.sessoes().getFirst().exercicios().getFirst().series().stream().map(Serie::tipo).toList();
    }

    @Test
    void siglasComunsViramOCodigoDoTipoPeloPapel() {
        ConteudoTreino r = TiposDaMetodologia.normalizar(
                treino("WS", "FS", "AQ", "BO", "TS", "Warm-up", "Back off", "TRABALHO", "preparatoria"), PADRAO);
        assertThat(tipos(r)).containsExactly("WORKING", "FEEDER", "WARM_UP", "BACK_OFF", "TOP_SET", "WARM_UP", "BACK_OFF",
                "WORKING", "FEEDER");
        // Só o Top set ganha carga ("acima da anterior" automático); os outros ficam sem carga, como vieram.
        assertThat(r.sessoes().getFirst().exercicios().getFirst().series()).extracting(Serie::modo)
                .containsExactly("NENHUMA", "NENHUMA", "NENHUMA", "NENHUMA", "ACIMA_DA_ANTERIOR", "NENHUMA", "NENHUMA",
                        "NENHUMA", "NENHUMA");
    }

    @Test
    void codigoIgualSemDiferencaDeCaixaENomeComAcentoSemAcento() {
        ConfiguracaoConsultoria config = new ConfiguracaoConsultoria(List.of(
                new TipoDeSerie("AQUEC", "Aquecimento geral", Papel.AQUECIMENTO, null, null, null, null, null),
                new TipoDeSerie("PRINCIPAL", "Série Principal", Papel.TRABALHO, null, null, null, null, null)),
                null, null, null, null, null);
        ConteudoTreino r = TiposDaMetodologia.normalizar(treino("aquec", "serie principal", "Série-Principal"), config);
        assertThat(tipos(r)).containsExactly("AQUEC", "PRINCIPAL", "PRINCIPAL");
    }

    @Test
    void siglaSemTipoDoPapelOuDesconhecidaFicaComoVeio() {
        ConfiguracaoConsultoria semBackOff = new ConfiguracaoConsultoria(List.of(
                new TipoDeSerie("WORKING", "WS", Papel.TRABALHO, null, null, null, null, null)), null, null, null, null, null);
        ConteudoTreino r = TiposDaMetodologia.normalizar(treino("BO", "TS", "Rest pause", "xyz"), semBackOff);
        assertThat(tipos(r)).containsExactly("BO", "TS", "Rest pause", "xyz");
        assertThat(r.sessoes().getFirst().exercicios().getFirst().series()).extracting(Serie::modo).containsOnly("NENHUMA");
    }

    @Test
    void cardioETipoNuloFicamComoEstao() {
        ExercicioPlano cardio = new ExercicioPlano(UUID.randomUUID(), null, "Esteira", ConteudoTreino.CARDIO, null, null,
                false, "nenhuma", List.of(Serie.de(UUID.randomUUID(), "WS", null, null, null)));
        ExercicioPlano semTipo = new ExercicioPlano(UUID.randomUUID(), null, "Remada", "MUSCULACAO", null, null, true, "kg",
                List.of(Serie.de(UUID.randomUUID(), null, 8, 10, null)));
        ConteudoTreino t = new ConteudoTreino(null, null, List.of(new Sessao(UUID.randomUUID(), "A", 1,
                ConteudoTreino.TREINO, null, null, null, List.of(cardio, semTipo))));
        ConteudoTreino r = TiposDaMetodologia.normalizar(t, PADRAO);
        assertThat(r.sessoes().getFirst().exercicios().get(0).series().getFirst().tipo()).isEqualTo("WS");
        assertThat(r.sessoes().getFirst().exercicios().get(1).series().getFirst().tipo()).isNull();
    }

    @Test
    void naoMexeNosOutrosCampos() {
        ConteudoTreino original = treino("WS");
        ConteudoTreino r = TiposDaMetodologia.normalizar(original, PADRAO);
        Serie antes = original.sessoes().getFirst().exercicios().getFirst().series().getFirst();
        Serie depois = r.sessoes().getFirst().exercicios().getFirst().series().getFirst();
        assertThat(depois).isEqualTo(antes.comTipo("WORKING"));
        assertThat(r.objetivo()).isEqualTo("obj");
        assertThat(r.sessoes().getFirst().exercicios().getFirst().nome()).isEqualTo("Supino");
    }

    @Test
    void aquecimentoLidoPerdeDescansoTecnicaEEsforco() {
        ConteudoTreino lido = treino("AQ", "WS").comExercicios(e -> e.comSeries(e.uid(), e.series().stream()
                .map(s -> s.comDescanso(60).comEsforco(ConteudoTreino.Esforco.deRir(3))).toList()));
        List<Serie> r = TiposDaMetodologia.normalizar(lido, PADRAO).sessoes().getFirst().exercicios().getFirst().series();
        assertThat(r.get(0).tipo()).isEqualTo("WARM_UP");
        assertThat(r.get(0).descansoSegundos()).isNull();
        assertThat(r.get(0).esforco()).isNull();
        assertThat(r.get(1).descansoSegundos()).isEqualTo(60);
        assertThat(r.get(1).esforco()).isEqualTo(ConteudoTreino.Esforco.deRir(3));
    }

    private static ConteudoTreino comTecnica(ConteudoTreino.Tecnica tecnica) {
        Serie serie = Serie.de(UUID.randomUUID(), "WS", 6, 8, null)
                .comTecnica(tecnica);
        ExercicioPlano ex = new ExercicioPlano(UUID.randomUUID(), null, "Supino", "MUSCULACAO", null, "obs", true, "kg",
                List.of(serie));
        return new ConteudoTreino(null, null,
                List.of(new Sessao(UUID.randomUUID(), "A", 1, ConteudoTreino.TREINO, null, null, null, List.of(ex))));
    }

    @Test
    void tecnicaDaMetodologiaFicaCompletaComOPadraoEACargaDeTrabalho() {
        ConteudoTreino r = TiposDaMetodologia.normalizar(
                comTecnica(ConteudoTreino.Tecnica.vazia(ConteudoTreino.REST_PAUSE)), PADRAO);

        Serie serie = r.sessoes().getFirst().exercicios().getFirst().series().getFirst();
        assertThat(serie.tecnica().tipo()).isEqualTo(ConteudoTreino.REST_PAUSE);
        assertThat(serie.tecnica().pausaSegundos()).isNotNull();
        assertThat(serie.tecnica().pausas()).isNotNull();
        assertThat(serie.carga().modo()).isEqualTo(ConteudoTreino.CARGA_TRABALHO);
    }

    @Test
    void topSetDaIaSemCargaEComTecnicaFicaAcimaDaAnteriorENaoViraCargaDeTrabalho() {
        Serie ts = Serie.de(UUID.randomUUID(), "TS", 6, 8, null)
                .comTecnica(ConteudoTreino.Tecnica.vazia(ConteudoTreino.REST_PAUSE));
        ExercicioPlano ex = new ExercicioPlano(UUID.randomUUID(), null, "Supino", "MUSCULACAO", null, "obs", true, "kg",
                List.of(ts));
        ConteudoTreino r = TiposDaMetodologia.normalizar(new ConteudoTreino(null, null,
                List.of(new Sessao(UUID.randomUUID(), "A", 1, ConteudoTreino.TREINO, null, null, null, List.of(ex)))), PADRAO);

        Serie serie = r.sessoes().getFirst().exercicios().getFirst().series().getFirst();
        assertThat(serie.tipo()).isEqualTo("TOP_SET");
        assertThat(serie.tecnica().tipo()).isEqualTo(ConteudoTreino.REST_PAUSE);
        assertThat(serie.carga()).isEqualTo(ConteudoTreino.Carga.de(ConteudoTreino.ACIMA_DA_ANTERIOR));
    }

    @Test
    void tecnicaForaDaMetodologiaSaiEViraNotaNaObservacao() {
        ConfiguracaoConsultoria semTecnicas = new ConfiguracaoConsultoria(List.of(
                new TipoDeSerie("WORKING", "WS", Papel.TRABALHO, null, null, null, null, null)), null, null, null, null, null);

        ConteudoTreino r = TiposDaMetodologia.normalizar(
                comTecnica(ConteudoTreino.Tecnica.restPause(20, null, 1)), semTecnicas);

        ExercicioPlano ex = r.sessoes().getFirst().exercicios().getFirst();
        assertThat(ex.series().getFirst().tecnica()).isNull();
        assertThat(ex.observacao()).isEqualTo("obs Técnica: Rest pause.");
    }

    @Test
    void combinacaoQueAConsultoriaNaoUsaSaiEVaiParaAObservacao() {
        ConfiguracaoConsultoria semCombinacoes = new ConfiguracaoConsultoria(PADRAO.tipos(), PADRAO.tecnicas(), List.of(),
                PADRAO.arredondamentoKg(), "", "");
        UUID grupo = UUID.randomUUID();
        ExercicioPlano e = new ExercicioPlano(UUID.randomUUID(), null, "Supino", null, null, null, true, "kg", List.of())
                .comGrupoUid(grupo);
        ConteudoTreino treino = new ConteudoTreino(null, null, List.of(new Sessao(UUID.randomUUID(), "A", null, null, null,
                null, null, List.of(e), List.of(new ConteudoTreino.Grupo(grupo, ConteudoTreino.SUPERSET, null, null)))));

        Sessao s = TiposDaMetodologia.normalizar(treino, semCombinacoes).sessoes().getFirst();

        assertThat(s.grupos()).isEmpty();
        assertThat(s.exercicios().getFirst().grupoUid()).isNull();
        assertThat(s.exercicios().getFirst().observacao()).isEqualTo("Conjugado no documento: Superset.");
        assertThat(TiposDaMetodologia.normalizar(treino, PADRAO).sessoes().getFirst().grupos()).hasSize(1);
    }
}
