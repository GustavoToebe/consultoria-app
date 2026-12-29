package br.com.treinos.api.receitas;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ValidadorTreino;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/** As receitas padrão nascem no contrato novo: códigos de tipo da metodologia padrão, séries e blocos de cardio válidos. */
class ReceitasPadraoTest {

    /** As de musculação; as de cardio têm os seus testes no fim. */
    private static List<ReceitasPadrao.Padrao> series() {
        List<String> cardio = ReceitasPadrao.cardio().stream().map(ReceitasPadrao.Padrao::nome).toList();
        return ReceitasPadrao.todas().stream().filter(p -> p.tipo() == Receita.Tipo.SERIES && !cardio.contains(p.nome())).toList();
    }

    private static List<ConteudoTreino.Cardio> blocosDe(String nome) {
        return ((ReceitaSeries) ReceitasPadrao.todas().stream().filter(p -> p.nome().equals(nome)).findFirst().orElseThrow().conteudo())
                .series().stream().map(Serie::cardio).toList();
    }

    @Test
    void asReceitasDeCardioSaoSoDeCardioEPassamPelasRegrasDoBloco() {
        assertThat(ReceitasPadrao.cardio()).extracting(ReceitasPadrao.Padrao::nome).containsExactly("Leve de 30 min", "Leve de 45 min",
                "HIIT 30/30", "Tabata", "HIIT longo 5 × 3 min", "4 × 4", "SIT 6 × 30 s", "RST 10 × 6 s", "HIIT + leve");
        assertThat(ReceitasPadrao.todas()).containsAll(ReceitasPadrao.cardio());
        assertThat(ReceitasPadrao.todas()).extracting(p -> p.tipo() + "/" + p.nome()).doesNotHaveDuplicates();
        for (ReceitasPadrao.Padrao p : ReceitasPadrao.cardio()) {
            for (Serie x : ((ReceitaSeries) p.conteudo()).series()) {
                assertThat(x.cardio()).as(p.nome()).isNotNull();
                assertThat(ValidadorTreino.problemasDaSerie(x, true)).as(p.nome()).isEmpty();
            }
        }
    }

    @Test
    void temposEZonasDasReceitasDeCardio() {
        // O contínuo sai sem chave nova: vale também com o intervalado desligado.
        assertThat(blocosDe("Leve de 30 min")).containsExactly(new ConteudoTreino.Cardio(30, null, null, 2, null));
        assertThat(blocosDe("Leve de 45 min")).containsExactly(new ConteudoTreino.Cardio(45, null, null, 2, null));
        assertThat(blocosDe("4 × 4")).containsExactly(new ConteudoTreino.Cardio(null, null, null, 4,
                new ConteudoTreino.Cardio.Intervalos(240, 180, 4), ConteudoTreino.ModoDeCardio.INTERVALADO,
                ConteudoTreino.ProtocoloDeCardio.LONGO, 600, 300, null, null));
        assertThat(blocosDe("SIT 6 × 30 s")).containsExactly(new ConteudoTreino.Cardio(null, null, null, null,
                new ConteudoTreino.Cardio.Intervalos(30, 180, 6), ConteudoTreino.ModoDeCardio.INTERVALADO,
                ConteudoTreino.ProtocoloDeCardio.SIT, 240, 180, null, true));
        ConteudoTreino.Cardio hiit = blocosDe("HIIT 30/30").getFirst();
        List<ConteudoTreino.Cardio> dois = blocosDe("HIIT + leve");
        assertThat(dois).hasSize(2);
        assertThat(dois.get(0)).isEqualTo(new ConteudoTreino.Cardio(null, null, null, 5, hiit.intervalos(), hiit.modo(),
                hiit.protocolo(), hiit.aquecimentoSeg(), null, null, null));
        assertThat(dois.get(1)).isEqualTo(new ConteudoTreino.Cardio(15, null, null, 2, null));
    }

    @Test
    void todasAsReceitasDeSeriesPassamPelasRegrasDaSerie() {
        assertThat(series()).isNotEmpty();
        for (ReceitasPadrao.Padrao p : series()) {
            for (Serie x : ((ReceitaSeries) p.conteudo()).series()) {
                assertThat(ValidadorTreino.problemasDaSerie(x, false)).as(p.nome()).isEmpty();
            }
        }
    }

    @Test
    void tiposDasSeriesSaoCodigosDaMetodologiaPadrao() {
        Set<String> codigos = ConfiguracaoConsultoria.padrao().tipos().stream()
                .map(ConfiguracaoConsultoria.TipoDeSerie::codigo).collect(Collectors.toSet());
        for (ReceitasPadrao.Padrao p : series()) {
            for (Serie x : ((ReceitaSeries) p.conteudo()).series()) {
                assertThat(codigos).as(p.nome()).contains(x.tipo());
            }
        }
    }

    @Test
    void restPauseEATecnicaDaPropriaSerieDeTrabalho() {
        ReceitaSeries restPause = (ReceitaSeries) series().stream().filter(p -> p.nome().equals("WS + Rest pause"))
                .findFirst().orElseThrow().conteudo();
        assertThat(restPause.series()).hasSize(1);
        assertThat(restPause.series().get(0).tipo()).isEqualTo("WORKING");
        assertThat(restPause.series().get(0).deTrabalho()).isTrue();
        assertThat(restPause.series().get(0).tecnica().tipo()).isEqualTo("REST_PAUSE");
    }

    @Test
    void asSeisReceitasCompletasVemNoTopoDasReceitasDeSerie() {
        List<String> nomes = List.of("3 FS + WS + Rest pause", "3 FS + WS + 2 Back off", "3 FS + WS + Cluster",
                "3 FS + Cluster", "2 FS + WS + Back off", "2 FS + WS + Top set + Back off");
        assertThat(series().subList(0, 6)).extracting(ReceitasPadrao.Padrao::nome).containsExactlyElementsOf(nomes);
        assertThat(ReceitasPadrao.todas().get(0).tipo()).isEqualTo(Receita.Tipo.METODOLOGIA);
        assertThat(ReceitasPadrao.todas().subList(1, 7)).extracting(ReceitasPadrao.Padrao::nome)
                .containsExactlyElementsOf(nomes);
        assertThat(ReceitasPadrao.todas()).extracting(ReceitasPadrao.Padrao::tipo).doesNotContain(Receita.Tipo.PLANO_TREINO);

        List<Serie> restPause = serieDe("3 FS + WS + Rest pause");
        assertThat(restPause).extracting(Serie::tipo).containsExactly("FEEDER", "FEEDER", "FEEDER", "WORKING", "WORKING");
        assertThat(restPause).extracting(Serie::repsMin).containsExactly(3, 3, 3, 3, 6);
        assertThat(restPause).extracting(Serie::repsMax).containsExactly(5, 5, 5, 6, 8);
        assertThat(restPause.get(2).carga().percentualMin()).isEqualByComparingTo("85");
        assertThat(restPause.get(2).carga().percentualMax()).isEqualByComparingTo("90");
        assertThat(restPause.get(4).tecnica().tipo()).isEqualTo("REST_PAUSE");
        assertThat(restPause.get(4).tecnica().pausaSegundos()).isEqualTo(20);
        assertThat(restPause.get(4).tecnica().pausas()).isEqualTo(1);

        List<Serie> backOff = serieDe("3 FS + WS + 2 Back off");
        assertThat(backOff).extracting(Serie::tipo)
                .containsExactly("FEEDER", "FEEDER", "FEEDER", "WORKING", "BACK_OFF", "BACK_OFF");
        assertThat(backOff.get(4).carga().modo()).isEqualTo("PERCENTUAL_WS");
        assertThat(backOff.get(4).carga().percentualMin()).isEqualByComparingTo("85");
        assertThat(backOff.get(4).repsMin()).isEqualTo(6);
        assertThat(backOff.get(4).repsMax()).isEqualTo(8);

        assertThat(serieDe("3 FS + WS + Cluster")).extracting(Serie::tipo)
                .containsExactly("FEEDER", "FEEDER", "FEEDER", "WORKING", "WORKING");
        assertThat(serieDe("3 FS + Cluster")).extracting(Serie::tipo)
                .containsExactly("FEEDER", "FEEDER", "FEEDER", "WORKING");
        assertThat(serieDe("2 FS + WS + Back off")).extracting(Serie::tipo)
                .containsExactly("FEEDER", "FEEDER", "WORKING", "BACK_OFF");
        List<Serie> comTopSet = serieDe("2 FS + WS + Top set + Back off");
        assertThat(comTopSet).extracting(Serie::tipo).containsExactly("FEEDER", "FEEDER", "WORKING", "TOP_SET", "BACK_OFF");
        assertThat(comTopSet).extracting(Serie::repsMin).containsExactly(3, 3, 8, 6, 8);
        assertThat(comTopSet).extracting(Serie::repsMax).containsExactly(5, 5, 8, 8, 12);
        assertThat(comTopSet.get(0).carga().percentualMin()).isEqualByComparingTo("50");
        assertThat(comTopSet.get(1).carga().percentualMin()).isEqualByComparingTo("75");
        assertThat(comTopSet.get(2).carga().modo()).isEqualTo("CARGA_TRABALHO");
        assertThat(comTopSet.get(3).carga()).isEqualTo(Carga.de("ACIMA_DA_ANTERIOR"));
        assertThat(comTopSet.get(3).deTrabalho()).isFalse();
        assertThat(comTopSet.stream().filter(Serie::deTrabalho)).hasSize(1);
        assertThat(comTopSet.get(4).carga().modo()).isEqualTo("PERCENTUAL_WS");
        assertThat(comTopSet.get(4).carga().percentualMin()).isEqualByComparingTo("80");

        for (String nome : List.of("3 FS + WS + Cluster", "3 FS + Cluster")) {
            Serie cluster = serieDe(nome).getLast();
            assertThat(cluster.repsMin()).isEqualTo(12);
            assertThat(cluster.repsMax()).isEqualTo(12);
            assertThat(cluster.tecnica().tipo()).isEqualTo("CLUSTER");
            assertThat(cluster.tecnica().blocos()).containsExactly(3, 3, 3, 3);
            assertThat(cluster.tecnica().pausaSegundos()).isEqualTo(15);
        }

        // RIR 0 na série de trabalho e no back off; a preparação não leva esforço.
        for (String nome : nomes) {
            for (Serie x : serieDe(nome)) {
                if (x.tipo().equals("FEEDER")) {
                    assertThat(x.esforco()).as(nome).isNull();
                } else {
                    assertThat(x.esforco().rir()).as(nome).isZero();
                }
            }
        }
    }

    private static List<Serie> serieDe(String nome) {
        return ((ReceitaSeries) series().stream().filter(p -> p.nome().equals(nome)).findFirst().orElseThrow()
                .conteudo()).series();
    }

    @Test
    void osDoisExemplosExistemNaListaDepoisDoCatalogoComConteudoEsperado() {
        assertThat(ReceitasPadrao.NOMES_DOS_EXEMPLOS)
                .containsExactly("Exemplo: FS, WS e Cluster", "Exemplo: FS e Cluster");
        assertThat(ReceitasPadrao.exemplos()).extracting(ReceitasPadrao.Padrao::nome)
                .containsExactlyElementsOf(ReceitasPadrao.NOMES_DOS_EXEMPLOS);
        List<String> nomes = ReceitasPadrao.todas().stream().map(ReceitasPadrao.Padrao::nome).toList();
        assertThat(nomes).containsAll(ReceitasPadrao.NOMES_DOS_EXEMPLOS);
        assertThat(nomes.indexOf("Exemplo: FS, WS e Cluster")).isEqualTo(nomes.indexOf("FST-7") + 1);

        List<Serie> completa = ((ReceitaSeries) ReceitasPadrao.exemplos().get(0).conteudo()).series();
        assertThat(completa).extracting(Serie::tipo).containsExactly("FEEDER", "WORKING", "WORKING");
        assertThat(completa).extracting(Serie::repsMin).containsExactly(10, 6, 16);
        assertThat(completa).extracting(Serie::repsMax).containsExactly(15, 8, 16);
        List<Serie> curta = ((ReceitaSeries) ReceitasPadrao.exemplos().get(1).conteudo()).series();
        assertThat(curta).extracting(Serie::tipo).containsExactly("FEEDER", "WORKING");
        assertThat(curta.get(1)).isEqualTo(completa.get(2));

        for (List<Serie> series : List.of(completa, curta)) {
            Serie cluster = series.getLast();
            assertThat(cluster.tecnica().tipo()).isEqualTo("CLUSTER");
            assertThat(cluster.tecnica().blocos()).containsExactly(4, 4, 4, 4);
            assertThat(cluster.tecnica().pausaSegundos()).isEqualTo(15);
            assertThat(cluster.deTrabalho()).isTrue();
            assertThat(series.getFirst().tecnica()).isNull();
            assertThat(series).allSatisfy(s -> {
                assertThat(s.esforco()).isNull();
                assertThat(s.descansoSegundos()).isNull();
            });
        }
    }

    @Test
    void descricoesDosExemplosSaoNeutras() {
        for (ReceitasPadrao.Padrao p : ReceitasPadrao.exemplos()) {
            for (String proibida : List.of("vídeo", "video", "reunião", "reuniao")) {
                assertThat(p.descricao()).as(p.nome()).doesNotContainIgnoringCase(proibida);
            }
        }
    }

    @Test
    void metodologiaPadraoVemNaListaEPassaNaValidacaoDaReceita() {
        ReceitasPadrao.Padrao metodologia = ReceitasPadrao.todas().get(0);
        assertThat(metodologia.tipo()).isEqualTo(Receita.Tipo.METODOLOGIA);
        ConfiguracaoConsultoria.validarComoMetodologia((ConfiguracaoConsultoria) metodologia.conteudo());
    }
}
