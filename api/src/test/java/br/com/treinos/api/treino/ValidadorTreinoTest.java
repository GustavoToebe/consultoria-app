package br.com.treinos.api.treino;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.planos.ResultadoValidacao;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.CargaDaEtapa;
import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.Esforco;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Grupo;
import br.com.treinos.api.treino.ConteudoTreino.ModoDeCardio;
import br.com.treinos.api.treino.ConteudoTreino.ProtocoloDeCardio;
import br.com.treinos.api.treino.ConteudoTreino.TipoDeRecuperacao;
import br.com.treinos.api.treino.ConteudoTreino.Retomada;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.treino.ConteudoTreino.Tecnica;
import br.com.treinos.api.web.VideoUrls;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Regras de publicação das séries (tipo obrigatório, repetições, AMRAP, carga, esforço, cardio), das técnicas, da
 * execução (cadência, isometria) e dos grupos de exercícios (superset, circuito, pré e pós-exaustão).
 */
class ValidadorTreinoTest {

    private static final String BASE = "sessoes[0].exercicios[";
    private static final String SERIE0 = BASE + "0].series[0]";
    private static final String GRUPO0 = "sessoes[0].grupos[0]";
    private final ValidadorTreino validador = new ValidadorTreino(new VideoUrls(List.of("youtube.com")));

    // ---- Treino por semanas (docs/planos/treino-semanas-14-12.md) ----

    @Test
    void semanasValidasApontamOCaminhoDaSemanaENaoRepetemUid() {
        Sessao a = sessao(exercicio(ws()));
        Sessao b = sessao(exercicio(ws()));
        assertThat(caminhosDeErro(porSemanas(List.of(), List.of(List.of(a), List.of(b))))).isEmpty();
        // O mesmo dia em semanas diferentes não é "duas sessões no mesmo dia".
        assertThat(validador.validar(porSemanas(List.of(), List.of(List.of(a), List.of(b))), null, null).avisos().stream()
                .map(ResultadoValidacao.Problema::caminho)).doesNotContain("semanas[1].sessoes[0].diaSemana");
        // Erro dentro da semana 2: o caminho leva a semana.
        assertThat(caminhosDeErro(porSemanas(List.of(), List.of(List.of(a), List.of(sessao(exercicio(serie(null, 6, 8, CARGA, null))))))))
                .containsExactly("semanas[1].sessoes[0].exercicios[0].series[0].tipo");
        // Uid repetido entre semanas (semana copiada sem uids novos).
        assertThat(caminhosDeErro(porSemanas(List.of(), List.of(List.of(a), List.of(a))))).contains("semanas[1].sessoes[0].uid");
    }

    @Test
    void formaDasSemanas() {
        Sessao a = sessao(exercicio(ws()));
        Sessao b = sessao(exercicio(ws()));
        assertThat(caminhosDeErro(porSemanas(List.of(), List.of(List.of(a))))).containsExactly("semanas");
        assertThat(caminhosDeErro(porSemanas(List.of(sessao(exercicio(ws()))), List.of(List.of(a), List.of(b))))).containsExactly("sessoes");
        assertThat(caminhosDeErro(porSemanas(List.of(), List.of(List.of(a), List.of())))).containsExactly("semanas[1].sessoes");
        List<List<Sessao>> nove = new ArrayList<>();
        for (int i = 0; i < 9; i++) {
            nove.add(List.of(sessao(exercicio(ws()))));
        }
        assertThat(caminhosDeErro(porSemanas(List.of(), nove))).containsExactly("semanas");
    }

    @Test
    void todasAsSessoesECopiasLevamAsSemanas() {
        Sessao a = sessao(exercicio(ws()));
        Sessao b = sessao(exercicio(ws()));
        ConteudoTreino c = porSemanas(List.of(), List.of(List.of(a), List.of(b)));
        assertThat(c.todasAsSessoes()).containsExactly(a, b);
        ConteudoTreino copia = c.comUidsNovos();
        assertThat(copia.semanasOuVazio()).hasSize(2);
        assertThat(copia.sessoesOuVazio()).isEmpty();
        assertThat(copia.todasAsSessoes()).extracting(Sessao::uid).doesNotContain(a.uid(), b.uid());
        assertThat(c.comExercicios(e -> e).semanasOuVazio()).hasSize(2);
        assertThat(c.comMetodologia(null).semanasOuVazio()).hasSize(2);
        // Sem semanas: o de sempre.
        ConteudoTreino simples = new ConteudoTreino(null, null, List.of(a));
        assertThat(simples.todasAsSessoes()).containsExactly(a);
        assertThat(simples.sessoesPorCaminho()).containsOnlyKeys("sessoes[0]");
    }

    private static ConteudoTreino porSemanas(List<Sessao> raiz, List<List<Sessao>> semanas) {
        return new ConteudoTreino(null, null, raiz, null, semanas.stream().map(ConteudoTreino.Semana::new).toList());
    }

    private static Sessao sessao(ExercicioPlano... exercicios) {
        return new Sessao(UUID.randomUUID(), "Treino A", 1, "TREINO", null, null, null, List.of(exercicios));
    }

    // ---- Tipo, repetições e AMRAP ----

    @Test
    void serieSemTipoEErroEATecnicaNaoSubstituiOTipo() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(null, 6, 8, CARGA, null))))))
                .contains(SERIE0 + ".tipo");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("  ", 6, 8, CARGA, null)))))).contains(SERIE0 + ".tipo");
        // Rest pause sem tipo: a técnica entra na série de trabalho, não a substitui.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(), serie(null, 6, 8, CARGA, restPause(20, null, 1)))))))
                .containsExactly(BASE + "0].series[1].tipo");
        assertThat(mensagemDeErro(conteudo(List.of(exercicio(serie(null, 6, 8, CARGA, null)))), SERIE0 + ".tipo"))
                .isEqualTo("Série sem tipo.");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comTecnica(restPause(20, null, 1))))))).isEmpty();
    }

    @Test
    void repeticoesMinimaEMaximaJuntasEMinimoNaoMaiorQueOMaximo() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 8, 6, CARGA, null))))))
                .contains(SERIE0 + ".repsMax");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 8, null, CARGA, null))))))
                .contains(SERIE0 + ".repsMax");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", -1, 6, CARGA, null))))))
                .contains(SERIE0 + ".repsMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 501, CARGA, null))))))
                .contains(SERIE0 + ".repsMin");
        // Sem repetições nenhuma: série por tempo, válida.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", null, null, CARGA, null)))))).isEmpty();
    }

    @Test
    void amrapExcluiRepeticoes() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", null, null, CARGA, null).comAmrap(true))))))
                .isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, null).comAmrap(true))))))
                .contains(SERIE0 + ".amrap");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, null, CARGA, null).comAmrap(true))))))
                .contains(SERIE0 + ".amrap");
        // amrap falso é o mesmo que ausente.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, null).comAmrap(false))))))
                .isEmpty();
    }

    @Test
    void descansoEAlvoExtraTemLimite() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comDescanso(3601)))))).contains(SERIE0 + ".descansoSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comDescanso(-1)))))).contains(SERIE0 + ".descansoSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comDescanso(0)))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comAlvoExtra("x".repeat(120))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comAlvoExtra("x".repeat(121))))))).contains(SERIE0 + ".alvoExtra");
    }

    // ---- Carga ----

    @Test
    void percentualDaWsEmFaixaEFormaDeCargaInvalida() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 85, 90), null),
                ws()))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 90, 85), null),
                ws()))))).contains(SERIE0 + ".carga.percentualMax");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("FEEDER", 3, 3,
                new Carga("PERCENTUAL_WS", null, BigDecimal.valueOf(85), null, null, null), null), ws()))))).contains(SERIE0 + ".carga.percentualMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 201, null), null),
                ws()))))).contains(SERIE0 + ".carga.percentualMin");
        for (String antigo : List.of("RIR", "RPE", "LIVRE")) {
            assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 3, 6, Carga.de(antigo), null))))))
                    .as(antigo).contains(SERIE0 + ".carga.modo");
        }
    }

    @Test
    void percentualSemNenhumaSerieDeTrabalhoNoExercicioEAviso() {
        Serie fs = serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 85, null), null);
        ResultadoValidacao r = validador.validar(conteudo(List.of(exercicio(fs))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anyMatch(a -> a.caminho().equals(BASE + "0].series") && a.mensagem().contains("% da WS"));
        r = validador.validar(conteudo(List.of(exercicio(fs, ws()))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.mensagem().contains("% da WS"));
    }

    // ---- Esforço ----

    @Test
    void esforcoRirDeZeroADezRpeDeMeioEmMeioNuncaOsDois() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRir(0))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRir(5))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRir(10))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRir(11)))))))
                .contains(SERIE0 + ".esforco.rir");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRir(-1)))))))
                .contains(SERIE0 + ".esforco.rir");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRpe("8.5"))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRpe("8.25")))))))
                .contains(SERIE0 + ".esforco.rpe");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRpe("0.5")))))))
                .contains(SERIE0 + ".esforco.rpe");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(Esforco.deRpe("10.5")))))))
                .contains(SERIE0 + ".esforco.rpe");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(new Esforco(1, new BigDecimal("8"))))))))
                .contains(SERIE0 + ".esforco.rpe");
        // Esforço vazio é o mesmo que nenhum.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws().comEsforco(new Esforco(null, null))))))).isEmpty();
        // WS em RPE continua sendo série de trabalho: o que decide é a carga, não o esforço.
        assertThat(ws().comEsforco(Esforco.deRpe("8")).deTrabalho()).isTrue();
    }

    @Test
    void aquecimentoComEsforcoTecnicaOuDescansoNaoPublica() {
        Serie aquecimento = serie("WARM_UP", 10, 15, null, null);
        Serie completa = aquecimento.comEsforco(Esforco.deRir(1)).comDescanso(60).comTecnica(Tecnica.restPause(20, null, 1));
        ConteudoTreino antigo = conteudoComMetodologia(List.of(exercicio(completa, ws().comDescanso(90))));
        ResultadoValidacao r = validador.validar(antigo, null, null);
        assertThat(r.erros()).extracting(ResultadoValidacao.Problema::caminho).containsExactlyInAnyOrder(
                SERIE0 + ".descansoSegundos", SERIE0 + ".tecnica", SERIE0 + ".esforco.rir");
        assertThat(r.erros()).allSatisfy(e -> assertThat(e.mensagem()).startsWith("Aquecimento não leva "));
        r = validador.validar(conteudoComMetodologia(List.of(exercicio(aquecimento.comEsforco(Esforco.deRpe("6")), ws()))), null, null);
        assertThat(r.erros()).extracting(ResultadoValidacao.Problema::caminho).containsExactly(SERIE0 + ".esforco.rpe");
        // Sem metodologia o papel é desconhecido; descanso 0 e esforço vazio são o mesmo que nenhum.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(completa, ws()))))).isEmpty();
        assertThat(caminhosDeErro(conteudoComMetodologia(List.of(exercicio(
                aquecimento.comDescanso(0).comEsforco(new Esforco(null, null)), ws()))))).isEmpty();

        // A cópia (modelo aplicado, plano copiado) tira só do aquecimento e passa a publicar.
        ConteudoTreino copia = antigo.semCamposDoAquecimento(null);
        assertThat(validador.validar(copia, null, null).erros()).isEmpty();
        assertThat(copia.sessoes().getFirst().exercicios().getFirst().series().getFirst()).isEqualTo(completa
                .comEsforco(null).comDescanso(null).comTecnica(null));
        assertThat(copia.sessoes().getFirst().exercicios().getFirst().series().get(1).descansoSegundos()).isEqualTo(90);
        // Sem metodologia no conteúdo vale a de reserva; sem nenhuma, nada muda.
        ConteudoTreino solto = conteudo(List.of(exercicio(completa, ws())));
        assertThat(solto.semCamposDoAquecimento(null)).isEqualTo(solto);
        assertThat(solto.semCamposDoAquecimento(ConfiguracaoConsultoria.padrao()).sessoes().getFirst().exercicios().getFirst()
                .series().getFirst().descansoSegundos()).isNull();
    }

    @Test
    void rirZeroNaPreparacaoEAvisoPelaMetodologiaDoPlano() {
        ResultadoValidacao r;
        Serie fs = serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 85, null), null).comEsforco(Esforco.deRir(0));
        r = validador.validar(conteudoComMetodologia(List.of(exercicio(fs, ws()))), null, null);
        assertThat(r.avisos()).anyMatch(a -> a.caminho().equals(SERIE0 + ".esforco.rir"));
        // RIR 0 na série de trabalho é o normal; RIR 1 na preparação não incomoda; sem metodologia o papel é desconhecido.
        r = validador.validar(conteudoComMetodologia(List.of(exercicio(ws().comEsforco(Esforco.deRir(0))))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith("esforco.rir"));
        r = validador.validar(conteudoComMetodologia(List.of(exercicio(
                fs.comEsforco(Esforco.deRir(1)), ws()))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith("esforco.rir"));
        r = validador.validar(conteudo(List.of(exercicio(fs, ws()))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith("esforco.rir"));
    }

    // ---- Técnicas ----

    @Test
    void clusterTemRepeticoesIguaisASomaDosBlocos() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(), serie("WORKING", 6, 6, CARGA, cluster(List.of(4, 2), 15)))))))
                .isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(), serie("WORKING", 5, 5, CARGA, cluster(List.of(4, 2), 15)))))))
                .containsExactly(BASE + "0].series[1].repsMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 4, 4, CARGA, cluster(List.of(0), 15)))))))
                .contains(SERIE0 + ".tecnica.blocos");
        List<Integer> onze = new ArrayList<>();
        for (int i = 0; i < 11; i++) {
            onze.add(1);
        }
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 11, 11, CARGA, cluster(onze, 15)))))))
                .contains(SERIE0 + ".tecnica.blocos");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", null, null, CARGA, cluster(List.of(4, 4), 15)))))))
                .contains(SERIE0 + ".repsMin");
    }

    @Test
    void restPausePedePausaEmSegundosOuRespiracoesEAteCincoPausas() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, restPause(null, 5, null)))))))
                .isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, restPause(10, 5, 2)))))))
                .isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, restPause(null, null, 1)))))))
                .contains(SERIE0 + ".tecnica.pausaSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, restPause(20, null, 6)))))))
                .contains(SERIE0 + ".tecnica.pausas");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WORKING", 6, 8, CARGA, restPause(700, 31, null)))))))
                .contains(SERIE0 + ".tecnica.pausaSegundos", SERIE0 + ".tecnica.pausaRespiracoes");
    }

    @Test
    void dropSetConfereQuedasReducaoRepeticoesEAceitaPausaZero() {
        List<String> ruins = caminhosDeErro(conteudo(List.of(exercicio(serie(
                Tecnica.dropSet(0, 60, 0, -1))))));
        assertThat(ruins).contains(SERIE0 + ".tecnica.quedas", SERIE0 + ".tecnica.reducaoPercentual",
                SERIE0 + ".tecnica.repsPorQueda", SERIE0 + ".tecnica.pausaSegundos");

        // Só as quedas são obrigatórias: sem redução fixada e até a falha. Campos de outra técnica são ignorados.
        List<String> boas = caminhosDeErro(conteudo(List.of(exercicio(serie(
                new Tecnica("DROP_SET", null, 99, null, null, 2, null, null, null, null, null, null, null, null, null))))));
        assertThat(boas).noneMatch(c -> c.contains("tecnica"));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.dropSet(5, 50, 50, null)))))))
                .noneMatch(c -> c.contains("tecnica"));
        // Sem pausa entre as quedas (0 s) é válido; acima de 600 s não.
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.dropSet(2, null, null, 0)))))))
                .noneMatch(c -> c.contains("tecnica"));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.dropSet(2, null, null, 601)))))))
                .contains(SERIE0 + ".tecnica.pausaSegundos");
    }

    @Test
    void myoRepsConfereMiniSeriesRepeticoesEPausa() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.myoReps(5, 3, null, 5)))))))
                .noneMatch(c -> c.contains("tecnica"));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.myoReps(4, 5, 10, null)))))))
                .noneMatch(c -> c.contains("tecnica"));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.myoReps(1, 51, null, null)))))))
                .contains(SERIE0 + ".tecnica.miniSeries", SERIE0 + ".tecnica.repsPorMiniSerie", SERIE0 + ".tecnica.pausaSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.myoReps(11, 3, 10, null)))))))
                .contains(SERIE0 + ".tecnica.miniSeries");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.myoReps(null, null, 10, null)))))))
                .contains(SERIE0 + ".tecnica.miniSeries", SERIE0 + ".tecnica.repsPorMiniSerie");
    }

    @Test
    void partialRepsConfereRepeticoesEARegiao() {
        for (String regiao : ConteudoTreino.REGIOES) {
            assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.partialReps(5, regiao)))))))
                    .as(regiao).noneMatch(c -> c.contains("tecnica"));
        }
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.partialReps(31, "NO_MEIO")))))))
                .contains(SERIE0 + ".tecnica.repsParciais", SERIE0 + ".tecnica.regiao");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.partialReps(0, null)))))))
                .contains(SERIE0 + ".tecnica.repsParciais", SERIE0 + ".tecnica.regiao");
    }

    @Test
    void forcedRepsConfereAssistidasEAvisaDoParceiro() {
        ResultadoValidacao r = validador.validar(conteudo(List.of(exercicio(serie(Tecnica.forcedReps(2))))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anySatisfy(a -> {
            assertThat(a.caminho()).isEqualTo(SERIE0 + ".tecnica");
            assertThat(a.mensagem()).contains("parceiro");
        });
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.forcedReps(6)))))))
                .contains(SERIE0 + ".tecnica.repsAssistidas");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.forcedReps(null)))))))
                .contains(SERIE0 + ".tecnica.repsAssistidas");
        // As outras técnicas não avisam de parceiro.
        r = validador.validar(conteudo(List.of(exercicio(serie(restPause(20, null, 1))))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.mensagem().contains("parceiro"));
    }

    @Test
    void tecnicaDesconhecidaContinuaRecusada() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.vazia("PIRAMIDE")))))))
                .contains(SERIE0 + ".tecnica.tipo");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.vazia(null)))))))
                .contains(SERIE0 + ".tecnica.tipo");
    }

    // ---- Cardio ----

    @Test
    void exercicioDeCardioPedeCardioEProibeTipoCargaEsforcoRepeticoesETecnica() {
        Serie boa = cardio(new Cardio(30, null, "leve", 2, null));
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(
                cardio(new Cardio(null, null, null, null, new Cardio.Intervalos(30, 60, 8)))))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(
                cardio(new Cardio(null, new BigDecimal("5.5"), "6:00/km", null, null))))))).isEmpty();

        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(serie(null, null, null, null, null))))))
                .containsExactly(BASE + "0].series[0].cardio");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comTipo("WORKING"))))))
                .containsExactly(SERIE0 + ".tipo");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comCarga(Carga.de("CARGA_TRABALHO")))))))
                .containsExactly(SERIE0 + ".carga");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comEsforco(Esforco.deRir(1)))))))
                .containsExactly(SERIE0 + ".esforco");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comReps(10, 12))))))
                .containsExactly(SERIE0 + ".repsMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comAmrap(true))))))
                .containsExactly(SERIE0 + ".repsMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comTecnica(restPause(20, null, 1)))))))
                .containsExactly(SERIE0 + ".tecnica");
        // Carga NENHUMA e esforço vazio são o mesmo que nada.
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(boa.comCarga(Carga.de("NENHUMA"))
                .comEsforco(new Esforco(null, null))))))).isEmpty();
    }

    @Test
    void cardioConfereDuracaoDistanciaZonaEIntervalos() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(cardio(new Cardio(null, null, null, null, null)))))))
                .contains(SERIE0 + ".cardio.duracaoMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(cardio(new Cardio(0, null, null, null, null)))))))
                .contains(SERIE0 + ".cardio.duracaoMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(cardio(new Cardio(601, null, null, null, null)))))))
                .contains(SERIE0 + ".cardio.duracaoMin");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(cardio(new Cardio(30, BigDecimal.ZERO, null, 6, null)))))))
                .contains(SERIE0 + ".cardio.distanciaKm", SERIE0 + ".cardio.zona");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(cardio(new Cardio(30, null, "x".repeat(41), 0, null)))))))
                .contains(SERIE0 + ".cardio.ritmo", SERIE0 + ".cardio.zona");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(
                cardio(new Cardio(null, null, null, null, new Cardio.Intervalos(null, 3601, 0))))))))
                .contains(SERIE0 + ".cardio.intervalos.trabalhoSeg", SERIE0 + ".cardio.intervalos.descansoSeg",
                        SERIE0 + ".cardio.intervalos.voltas");
    }

    @Test
    void cardioForaDeExercicioDeCardioEErro() {
        Serie comCardio = ws().comCardio(new Cardio(30, null, null, null, null));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(comCardio))))).containsExactly(SERIE0 + ".cardio");
    }

    @Test
    void cardioNaoPedeTipoNemAvisaDeMetodologia() {
        ResultadoValidacao r = validador.validar(conteudoComMetodologia(List.of(exercicioDeCardio(
                cardio(new Cardio(30, null, null, null, null))))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith(".tipo"));
    }

    // ---- Cardio contínuo e intervalado (espelho de dominio/cardio.erroDoBloco; docs/planos/cardio-e-hiit.md) ----

    private static final String CARDIO0 = SERIE0 + ".cardio.";

    @Test
    void padraoDeCadaProtocoloNaoTemErro() {
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.CURTO, 300, 30, 30, 10, 300, 5, null))).isEmpty();
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.LONGO, 300, 180, 120, 5, 300, 4, null))).isEmpty();
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.SIT, 240, 30, 180, 6, 180, null, true))).isEmpty();
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.RST, 300, 6, 30, 10, 300, null, true))).isEmpty();
        // Protocolo nulo vale como personalizado; recuperação, aquecimento e desaquecimento nulos valem.
        assertThat(errosDoCardio(intervalado(null, null, 30, null, 8, null, null, null))).isEmpty();
    }

    @Test
    void intervaladoAntigoSegueAsRegrasAntigasESemIntervalosEOContinuo() {
        assertThat(errosDoCardio(new Cardio(30, null, null, 4, new Cardio.Intervalos(0, null, 8))))
                .containsExactly(Map.entry("intervalos.trabalhoSeg", "Tempo de esforço de 1 a 3600 segundos."));
        assertThat(errosDoCardio(new Cardio(null, null, null, 4, new Cardio.Intervalos(30, 60, 8)))).isEmpty();
        assertThat(errosDoCardio(new Cardio(null, null, null, null, null)))
                .containsExactly(Map.entry("duracaoMin", "Informe a duração ou a distância."));
        assertThat(errosDoCardio(new Cardio(0, null, null, null, null)))
                .containsExactly(Map.entry("duracaoMin", "Duração de 1 a 600 minutos."));
    }

    @Test
    void continuoRecusaCampoDoIntervalado() {
        assertThat(errosDoCardio(new Cardio(20, null, null, 4, new Cardio.Intervalos(30, 60, 8),
                ModoDeCardio.CONTINUO, null, null, null, null, null)))
                .containsExactly(Map.entry("intervalos", "Só vale no intervalado."));
        Map<String, String> erros = errosDoCardio(new Cardio(30, null, null, null, null, null, ProtocoloDeCardio.SIT,
                60, 60, TipoDeRecuperacao.PASSIVA, true));
        assertThat(erros.keySet()).containsExactlyInAnyOrder("protocolo", "aquecimentoSeg", "desaquecimentoSeg",
                "recuperacaoTipo", "esforcoMaximo");
        assertThat(erros.values()).containsOnly("Só vale no intervalado.");
    }

    @Test
    void intervaladoRecusaCampoDoContinuoEPedeEstimuloEVoltas() {
        Map<String, String> erros = errosDoCardio(new Cardio(30, new BigDecimal("5"), "6 min/km", null,
                new Cardio.Intervalos(30, 30, 10), ModoDeCardio.INTERVALADO, null, null, null, null, null));
        assertThat(erros.keySet()).containsExactlyInAnyOrder("duracaoMin", "distanciaKm", "ritmo");
        assertThat(erros.values()).containsOnly("Só vale no contínuo.");

        assertThat(errosDoCardio(new Cardio(null, null, null, null, null, ModoDeCardio.INTERVALADO, null, null, null,
                null, null))).containsExactly(Map.entry("intervalos.trabalhoSeg", "Estímulo de 1 s a 60 min."),
                Map.entry("intervalos.voltas", "Voltas de 1 a 100."));
    }

    @Test
    void intervaladoConfereOsLimitesSemRepetirOValor() {
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.CURTO, 3601, 3601, -1, 101, -1, 6, null)))
                .containsExactly(Map.entry("zona", "Zona de 1 a 5."),
                        Map.entry("intervalos.trabalhoSeg", "Estímulo de 1 s a 60 min."),
                        Map.entry("intervalos.descansoSeg", "Recuperação de 0 a 60 min."),
                        Map.entry("intervalos.voltas", "Voltas de 1 a 100."),
                        Map.entry("aquecimentoSeg", "Aquecimento de 0 a 60 min."),
                        Map.entry("desaquecimentoSeg", "Desaquecimento de 0 a 60 min."));
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.SIT, 0, 3600, 3601, 1, 3600, null, null)))
                .containsExactly(Map.entry("intervalos.descansoSeg", "Recuperação de 0 a 60 min."));
    }

    @Test
    void zonaEEsforcoMaximoNaoVaoJuntosEFalseViraNulo() {
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.SIT, 240, 30, 180, 6, 180, 5, true)))
                .containsExactly(Map.entry("esforcoMaximo", "Use a zona ou o esforço máximo, não os dois."));
        Cardio comFalse = intervalado(ProtocoloDeCardio.CURTO, 300, 30, 30, 10, 300, 5, false);
        assertThat(comFalse.esforcoMaximo()).isNull();
        assertThat(errosDoCardio(comFalse)).isEmpty();
    }

    @Test
    void foraDaFaixaDoProtocoloNaoERecusado() {
        // SIT com estímulo de 45 s e RST sem esforço máximo: só o aviso do app, nunca erro do servidor.
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.SIT, 240, 45, 180, 6, 180, null, true))).isEmpty();
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.RST, 300, 15, 90, 10, 300, 5, null))).isEmpty();
        assertThat(errosDoCardio(intervalado(ProtocoloDeCardio.CURTO, 300, 90, 30, 10, 300, 5, null))).isEmpty();
    }

    private Map<String, String> errosDoCardio(Cardio c) {
        Map<String, String> erros = new LinkedHashMap<>();
        validador.validar(conteudo(List.of(exercicioDeCardio(cardio(c)))), null, null).erros().forEach(e -> {
            assertThat(e.caminho()).startsWith(CARDIO0);
            erros.put(e.caminho().substring(CARDIO0.length()), e.mensagem());
        });
        return erros;
    }

    private static Cardio intervalado(ProtocoloDeCardio protocolo, Integer aquecimento, Integer estimulo,
                                      Integer recuperacao, Integer voltas, Integer desaquecimento, Integer zona,
                                      Boolean maximo) {
        return new Cardio(null, null, null, zona, new Cardio.Intervalos(estimulo, recuperacao, voltas),
                ModoDeCardio.INTERVALADO, protocolo, aquecimento, desaquecimento, null, maximo);
    }

    // ---- Execução ----

    @Test
    void cadenciaEmQuatroPartesEIsometriaDeUmACentoEVinte() {
        for (String boa : List.of("3-1-1-0", "2-0-X-1", "X-X-X-X", "")) {
            assertThat(caminhosDeErro(conteudo(List.of(execucao(boa, null))))).as(boa)
                    .doesNotContain(BASE + "0].cadencia");
        }
        for (String ruim : List.of("3-1-1", "3-1-1-0-0", "31-1-0", "3-1-x-0", "3 1 1 0", "a-b-c-d", "10-1-1-0")) {
            assertThat(caminhosDeErro(conteudo(List.of(execucao(ruim, null))))).as(ruim).contains(BASE + "0].cadencia");
        }
        assertThat(caminhosDeErro(conteudo(List.of(execucao(null, 0))))).contains(BASE + "0].isometriaSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(execucao(null, 121))))).contains(BASE + "0].isometriaSegundos");
        assertThat(caminhosDeErro(conteudo(List.of(execucao(null, 10))))).doesNotContain(BASE + "0].isometriaSegundos");
    }

    // ---- Grupos ----

    @Test
    void supersetEAgonistaAntagonistaPedemPeloMenosDois() {
        for (String tecnica : List.of("SUPERSET", "AGONISTA_ANTAGONISTA")) {
            Grupo g = grupo(tecnica, null, null);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g)))).as(tecnica).isEmpty();
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g)), List.of(g)))).as(tecnica).contains(GRUPO0);
        }
    }

    @Test
    void triSetGiantSetECircuitoPedemTresQuatroETres() {
        Grupo tri = grupo("TRI_SET", null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(tri), noGrupo(tri)), List.of(tri)))).contains(GRUPO0);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(tri), noGrupo(tri), noGrupo(tri)), List.of(tri)))).isEmpty();
        Grupo giant = grupo("GIANT_SET", null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(giant), noGrupo(giant), noGrupo(giant)), List.of(giant))))
                .contains(GRUPO0);
        assertThat(caminhosDeErro(conteudoComGrupos(
                List.of(noGrupo(giant), noGrupo(giant), noGrupo(giant), noGrupo(giant)), List.of(giant)))).isEmpty();
        Grupo circuito = grupo("CIRCUITO", 60, 3);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(circuito), noGrupo(circuito)), List.of(circuito))))
                .contains(GRUPO0);
        assertThat(caminhosDeErro(conteudoComGrupos(
                List.of(noGrupo(circuito), noGrupo(circuito), noGrupo(circuito)), List.of(circuito)))).isEmpty();
    }

    @Test
    void circuitoPedeVoltasDeUmAVinteEOutrosGruposIgnoramVoltas() {
        for (Integer voltas : new Integer[] {null, 0, 21}) {
            Grupo c = grupo("CIRCUITO", 60, voltas);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(c), noGrupo(c), noGrupo(c)), List.of(c))))
                    .as("voltas " + voltas).containsExactly(GRUPO0 + ".voltas");
        }
        Grupo superset = grupo("SUPERSET", 60, 99);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(superset), noGrupo(superset)), List.of(superset)))).isEmpty();
    }

    @Test
    void circuitoComVoltasDiferentesDasSeriesDeUmMembroSoAvisa() {
        Grupo c = grupo("CIRCUITO", 60, 3);
        ResultadoValidacao r = validador.validar(conteudoComGrupos(List.of(noGrupo(c), noGrupo(c), noGrupo(c)), List.of(c)),
                null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anyMatch(a -> a.caminho().equals(GRUPO0 + ".voltas") && a.mensagem().contains("3 séries")
                && a.mensagem().contains("Rosca direta tem 1"));
        Grupo umaVolta = grupo("CIRCUITO", 60, 1);
        ResultadoValidacao certo = validador.validar(conteudoComGrupos(
                List.of(noGrupo(umaVolta), noGrupo(umaVolta), noGrupo(umaVolta)), List.of(umaVolta)), null, null);
        assertThat(certo.avisos()).noneMatch(a -> a.caminho().startsWith(GRUPO0));
    }

    @Test
    void preEPosExaustaoTemExatamenteDoisExerciciosESemDescansoDoGrupo() {
        for (String tecnica : List.of("PRE_EXAUSTAO", "POS_EXAUSTAO")) {
            Grupo g = grupo(tecnica, null, null);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g)))).as(tecnica).isEmpty();
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g)), List.of(g)))).as(tecnica).contains(GRUPO0);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g), noGrupo(g)), List.of(g))))
                    .as(tecnica).contains(GRUPO0);
            Grupo comDescanso = grupo(tecnica, 60, null);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(comDescanso), noGrupo(comDescanso)),
                    List.of(comDescanso)))).as(tecnica).containsExactly(GRUPO0 + ".descansoAposSegundos");
        }
    }

    @Test
    void descansoDepoisDoGrupoDeZeroATresMilESeiscentos() {
        for (int descanso : new int[] {0, 90, 3600}) {
            Grupo g = grupo("SUPERSET", descanso, null);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g)))).as("" + descanso).isEmpty();
        }
        for (int descanso : new int[] {-1, 3601}) {
            Grupo g = grupo("SUPERSET", descanso, null);
            assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g))))
                    .as("" + descanso).containsExactly(GRUPO0 + ".descansoAposSegundos");
        }
    }

    @Test
    void membrosDoGrupoPrecisamSerContiguos() {
        Grupo g = grupo("TRI_SET", null, null);
        List<ExercicioPlano> separados = List.of(noGrupo(g), solto(), noGrupo(g), noGrupo(g));
        assertThat(caminhosDeErro(conteudoComGrupos(separados, List.of(g)))).containsExactly(GRUPO0);
        List<ExercicioPlano> juntos = List.of(solto(), noGrupo(g), noGrupo(g), noGrupo(g), solto());
        assertThat(caminhosDeErro(conteudoComGrupos(juntos, List.of(g)))).isEmpty();
    }

    @Test
    void doisGruposNaMesmaSessaoCadaUmComSeusMembros() {
        Grupo a = grupo("SUPERSET", 60, null);
        Grupo b = grupo("PRE_EXAUSTAO", null, null);
        List<ExercicioPlano> exercicios = List.of(noGrupo(a), noGrupo(a), noGrupo(b), noGrupo(b));
        assertThat(caminhosDeErro(conteudoComGrupos(exercicios, List.of(a, b)))).isEmpty();
    }

    @Test
    void grupoVaiAteSeisExercicios() {
        Grupo g = grupo("GIANT_SET", null, null);
        List<ExercicioPlano> seis = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            seis.add(noGrupo(g));
        }
        assertThat(caminhosDeErro(conteudoComGrupos(seis, List.of(g)))).isEmpty();
        List<ExercicioPlano> sete = new ArrayList<>(seis);
        sete.add(noGrupo(g));
        assertThat(caminhosDeErro(conteudoComGrupos(sete, List.of(g)))).containsExactly(GRUPO0);
    }

    @Test
    void grupoUidPrecisaExistirEGrupoSemMembrosEErro() {
        Grupo g = grupo("SUPERSET", null, null);
        ExercicioPlano orfao = new ExercicioPlano(UUID.randomUUID(), null, "Rosca direta", "LIVRE", null, null, true, "kg",
                List.of(ws()), null, null, UUID.randomUUID());
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(orfao), List.of())))
                .containsExactly(BASE + "0].grupoUid");
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(solto()), List.of(g)))).containsExactly(GRUPO0);
    }

    @Test
    void tecnicaDeGrupoInvalidaEUidDeGrupoRepetidoOuAusente() {
        Grupo invalido = grupo("SUPERSERIE", null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(invalido), noGrupo(invalido)), List.of(invalido))))
                .contains(GRUPO0 + ".tecnica");
        Grupo semTecnica = grupo(null, null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(semTecnica)), List.of(semTecnica))))
                .contains(GRUPO0 + ".tecnica");
        Grupo semUid = new Grupo(null, "SUPERSET", null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(solto()), List.of(semUid)))).contains(GRUPO0 + ".uid");
        Grupo g = grupo("SUPERSET", null, null);
        Grupo igual = new Grupo(g.uid(), "SUPERSET", null, null);
        assertThat(caminhosDeErro(conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g, igual))))
                .contains("sessoes[0].grupos[1].uid");
    }

    // ---- Metodologia do plano ----

    @Test
    void tipoForaDaMetodologiaEAvisoNaoErro() {
        ResultadoValidacao r = validador.validar(conteudoComMetodologia(List.of(exercicio(serieDoTipo("PIRAMIDE")))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anySatisfy(a -> {
            assertThat(a.caminho()).isEqualTo(SERIE0 + ".tipo");
            assertThat(a.mensagem()).contains("não está na metodologia do plano");
        });
    }

    @Test
    void umAvisoPorTipoDesconhecidoEmCadaExercicio() {
        ExercicioPlano duasPiramides = new ExercicioPlano(UUID.randomUUID(), null, "Supino reto com barra", "LIVRE", null,
                null, true, "kg", List.of(serieDoTipo("PIRAMIDE"), serieDoTipo("PIRAMIDE"), serieDoTipo("ESCADA")));
        ResultadoValidacao r = validador.validar(conteudoComMetodologia(List.of(duasPiramides)), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos().stream().filter(a -> a.caminho().endsWith(".tipo")).map(a -> a.caminho()))
                .containsExactly(SERIE0 + ".tipo", BASE + "0].series[2].tipo");
    }

    @Test
    void tecnicaForaDaMetodologiaEAvisoNaoErro() {
        Serie negativa = serie(Tecnica.vazia(ConteudoTreino.NEGATIVA));
        ResultadoValidacao r = validador.validar(conteudoComMetodologia(List.of(exercicio(negativa))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anySatisfy(a -> {
            assertThat(a.caminho()).isEqualTo(SERIE0 + ".tecnica");
            assertThat(a.mensagem()).contains("não está na metodologia do plano");
        });
    }

    @Test
    void semMetodologiaNaoAvisaDaTecnica() {
        ResultadoValidacao r = validador.validar(conteudo(List.of(exercicio(serie(Tecnica.vazia(ConteudoTreino.GVT))))), null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).noneMatch(a -> a.mensagem().contains("não está na metodologia"));
    }

    @Test
    void combinacaoForaDaMetodologiaEAvisoNaoErro() {
        ConfiguracaoConsultoria semCombinacao = new ConfiguracaoConsultoria(ConfiguracaoConsultoria.padrao().tipos(),
                ConfiguracaoConsultoria.padrao().tecnicas(), List.of(), ConfiguracaoConsultoria.padrao().arredondamentoKg(),
                "", "");
        Grupo g = grupo("SUPERSET", 60, null);
        ConteudoTreino conteudo = conteudoComGrupos(List.of(noGrupo(g), noGrupo(g)), List.of(g))
                .comMetodologia(new ConteudoTreino.Metodologia(null, "M", semCombinacao));
        ResultadoValidacao r = validador.validar(conteudo, null, null);
        assertThat(r.erros()).isEmpty();
        assertThat(r.avisos()).anySatisfy(a -> {
            assertThat(a.caminho()).isEqualTo(GRUPO0 + ".tecnica");
            assertThat(a.mensagem()).contains("não está na metodologia do plano");
        });
    }

    @Test
    void cadaTecnicaDescritivaPublicaSemErro() {
        for (String tipo : ConteudoTreino.DESCRITIVAS) {
            Tecnica cheia = new Tecnica(tipo, 20, 5, 2, List.of(4, 2), 2, 20, 8, 3, 5, 4, "LIVRE", 2, null, null);
            assertThat(cheia.problemas()).as(tipo).isEmpty();
            assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie(Tecnica.vazia(tipo))))))).as(tipo).isEmpty();
        }
    }

    @Test
    void semMetodologiaNaoAvisaDoTipo() {
        ResultadoValidacao r = validador.validar(conteudo(List.of(exercicio(serieDoTipo("PIRAMIDE")))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith(".tipo"));
    }

    @Test
    void codigoDoTipoComEspacosNasPontasNaoAvisa() {
        ResultadoValidacao r = validador.validar(conteudoComMetodologia(List.of(exercicio(serieDoTipo(" WORKING ")))), null, null);
        assertThat(r.avisos()).noneMatch(a -> a.caminho().endsWith(".tipo"));
    }

    @Test
    void problemasDaSerieSaoReusadosPelasReceitasDeSeries() {
        assertThat(ValidadorTreino.problemasDaSerie(ws(), false)).isEmpty();
        assertThat(ValidadorTreino.problemasDaSerie(serie(null, 6, 8, CARGA, null), false)).containsKey("tipo");
        assertThat(ValidadorTreino.problemasDaSerie(ws().comEsforco(Esforco.deRir(11)), false)).containsKey("esforco.rir");
        assertThat(ValidadorTreino.problemasDaSerie(ws().comEsforco(Esforco.deRir(10)), false)).isEmpty();
        assertThat(ValidadorTreino.problemasDaSerie(cardio(new Cardio(20, null, null, null, null)), true)).isEmpty();
        assertThat(ValidadorTreino.problemasDaSerie(ws(), true)).containsKey("cardio");
        Map<String, String> p = ValidadorTreino.problemasDaSerie(serie("WORKING", 8, 6, CARGA, null), false);
        assertThat(p).containsOnlyKeys("repsMax");
    }

    // ---- Carga fixa (valorKg) ----

    private static Serie fixa(String tipo, String kg) {
        return serie(tipo, 10, 12, Carga.fixa(new BigDecimal(kg)), null);
    }

    @Test
    void cargaFixaExigeValorEmKgAteOTetoSemPercentual() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(fixa("WARM_UP", "12"), ws()))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(fixa("WARM_UP", "12.5"), ws()))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(fixa("WARM_UP", "1000"), ws()))))).isEmpty();
        for (String ruim : List.of("0", "-5", "1000.01", "12.345")) {
            assertThat(caminhosDeErro(conteudo(List.of(exercicio(fixa("WARM_UP", ruim), ws())))))
                    .as(ruim).contains(SERIE0 + ".carga.valorKg");
        }
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(
                serie("WARM_UP", 10, 12, Carga.de("CARGA_FIXA"), null), ws()))))).contains(SERIE0 + ".carga.valorKg");
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(serie("WARM_UP", 10, 12,
                new Carga("CARGA_FIXA", new BigDecimal("50"), null, new BigDecimal("12"), null, null), null), ws())))))
                .contains(SERIE0 + ".carga.percentualMin");
    }

    @Test
    void acimaDaAnteriorAutomaticoOuComFaixaValida() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(),
                serie("TOP_SET", 6, 8, Carga.de("ACIMA_DA_ANTERIOR"), null)))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(),
                serie("TOP_SET", 6, 8, Carga.percentual("ACIMA_DA_ANTERIOR", 5, 10), null)))))).isEmpty();
        assertThat(new Carga("ACIMA_DA_ANTERIOR", new BigDecimal("2.5"), new BigDecimal("2.5"), null, null, null).problemas()).isEmpty();
        assertThat(new Carga("ACIMA_DA_ANTERIOR", BigDecimal.ONE, BigDecimal.valueOf(100), null, null, null).problemas()).isEmpty();
        // Não é série de trabalho: não dá a carga do dia nem a referência do % da WS.
        assertThat(serie("TOP_SET", 6, 8, Carga.de("ACIMA_DA_ANTERIOR"), null).deTrabalho()).isFalse();
    }

    @Test
    void acimaDaAnteriorRecusaFaixaInvalida() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(),
                serie("TOP_SET", 6, 8, Carga.percentual("ACIMA_DA_ANTERIOR", 10, 5), null))))))
                .contains(BASE + "0].series[1].carga.percentualMax");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", BigDecimal.valueOf(5), null, null, null, null).problemas()).containsOnlyKeys("percentualMin");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", null, BigDecimal.valueOf(10), null, null, null).problemas()).containsOnlyKeys("percentualMin");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", BigDecimal.ZERO, BigDecimal.valueOf(5), null, null, null).problemas())
                .containsOnlyKeys("percentualMin");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", new BigDecimal("-1"), BigDecimal.valueOf(5), null, null, null).problemas())
                .containsOnlyKeys("percentualMin");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", BigDecimal.valueOf(5), BigDecimal.valueOf(101), null, null, null).problemas())
                .containsOnlyKeys("percentualMax");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", null, null, new BigDecimal("12"), null, null).problemas()).containsOnlyKeys("valorKg");
    }

    @Test
    void acimaDaAnteriorEmKgAceitaFaixaValida() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(),
                serie("TOP_SET", 6, 8, Carga.acimaEmKg(new BigDecimal("2.5"), new BigDecimal("5")), null)))))).isEmpty();
        assertThat(Carga.acimaEmKg(new BigDecimal("2"), new BigDecimal("2")).problemas()).isEmpty();
        assertThat(Carga.acimaEmKg(new BigDecimal("0.25"), new BigDecimal("100")).problemas()).isEmpty();
        // Não é série de trabalho, como o acima em percentual.
        assertThat(serie("TOP_SET", 6, 8, Carga.acimaEmKg(BigDecimal.ONE, BigDecimal.TEN), null).deTrabalho()).isFalse();
    }

    @Test
    void acimaDaAnteriorEmKgRecusaFaixaInvalida() {
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(ws(),
                serie("TOP_SET", 6, 8, Carga.acimaEmKg(new BigDecimal("5"), new BigDecimal("2")), null))))))
                .contains(BASE + "0].series[1].carga.kgMax");
        assertThat(Carga.acimaEmKg(new BigDecimal("5"), null).problemas()).containsOnlyKeys("kgMin");
        assertThat(Carga.acimaEmKg(null, new BigDecimal("5")).problemas()).containsOnlyKeys("kgMin");
        assertThat(Carga.acimaEmKg(BigDecimal.ZERO, new BigDecimal("5")).problemas()).containsOnlyKeys("kgMin");
        assertThat(Carga.acimaEmKg(new BigDecimal("-1"), new BigDecimal("5")).problemas()).containsOnlyKeys("kgMin");
        assertThat(Carga.acimaEmKg(new BigDecimal("2.555"), new BigDecimal("5")).problemas()).containsOnlyKeys("kgMin");
        assertThat(Carga.acimaEmKg(new BigDecimal("2"), new BigDecimal("100.01")).problemas()).containsOnlyKeys("kgMax");
        assertThat(Carga.acimaEmKg(new BigDecimal("2"), new BigDecimal("4.005")).problemas()).containsOnlyKeys("kgMax");
        // Percentual e kg juntos, ou kg com o valor da carga fixa, não valem.
        assertThat(new Carga("ACIMA_DA_ANTERIOR", BigDecimal.valueOf(5), BigDecimal.TEN, null, BigDecimal.ONE, BigDecimal.TEN)
                .problemas()).containsOnlyKeys("kgMin");
        assertThat(new Carga("ACIMA_DA_ANTERIOR", null, null, new BigDecimal("12"), BigDecimal.ONE, BigDecimal.TEN)
                .problemas()).containsOnlyKeys("valorKg");
    }

    @Test
    void faixaEmKgSoVaiNoAcimaDaAnterior() {
        for (String modo : List.of("CARGA_TRABALHO", "NENHUMA", "PERCENTUAL_WS", "CARGA_FIXA")) {
            assertThat(new Carga(modo, null, null, "CARGA_FIXA".equals(modo) ? new BigDecimal("12") : null,
                    BigDecimal.ONE, BigDecimal.TEN).problemas()).as(modo).containsKey("kgMin");
        }
    }

    @Test
    void outrasFormasDeCargaRecusamValorKg() {
        for (String modo : List.of("CARGA_TRABALHO", "NENHUMA")) {
            assertThat(new Carga(modo, null, null, new BigDecimal("12"), null, null).problemas())
                    .as(modo).containsOnlyKeys("valorKg");
        }
        assertThat(new Carga("PERCENTUAL_WS", new BigDecimal("50"), null, new BigDecimal("12"), null, null).problemas())
                .containsOnlyKeys("valorKg");
    }

    @Test
    void cargaFixaNaoESerieDeTrabalho() {
        Serie fixa = fixa("WARM_UP", "12");
        assertThat(fixa.deTrabalho()).isFalse();
        // Não é a série de trabalho que o aviso do % exige.
        ResultadoValidacao r = validador.validar(conteudo(List.of(exercicio(fixa,
                serie("FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 85, null), null)))), null, null);
        assertThat(r.avisos()).anyMatch(a -> a.mensagem().contains("% da WS"));
    }

    @Test
    void cargaFixaSoEmExercicioComCargaEFicaForaDoCardio() {
        ExercicioPlano semCarga = new ExercicioPlano(UUID.randomUUID(), null, "Flexão", "PESO_CORPORAL", null, null, true,
                "nenhuma", List.of(fixa("WARM_UP", "12")));
        assertThat(caminhosDeErro(conteudo(List.of(semCarga)))).contains(SERIE0 + ".carga.modo");
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(
                cardio(new Cardio(20, null, null, null, null)).comCarga(Carga.fixa(new BigDecimal("12")))))))).contains(SERIE0 + ".carga");
        // Kg solto na carga NENHUMA de uma série de cardio também é recusado (o app antigo apagaria o pacote).
        assertThat(caminhosDeErro(conteudo(List.of(exercicioDeCardio(
                cardio(new Cardio(20, null, null, null, null)).comCarga(
                        new Carga("NENHUMA", null, null, new BigDecimal("12"), null, null))))))).contains(SERIE0 + ".carga.valorKg");
    }

    // ---- Carga por bloco e retomadas (docs/series-etapas.md, lote C) ----

    private static final CargaDaEtapa DA_SERIE = new CargaDaEtapa("DA_SERIE", null);

    private static CargaDaEtapa pct(Integer p) {
        return new CargaDaEtapa("PERCENTUAL_WS", p);
    }

    @Test
    void cargaPorBlocoUmaParaCadaBlocoComPercentualDe1A200() {
        Serie boa = serie("WORKING", 10, 10, CARGA, cluster(List.of(4, 4, 2), 15)
                .comCargasDosBlocos(List.of(DA_SERIE, pct(90), pct(80))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(boa))))).isEmpty();

        Serie curta = serie("WORKING", 10, 10, CARGA, cluster(List.of(4, 4, 2), 15).comCargasDosBlocos(List.of(DA_SERIE, pct(90))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(curta))))).containsExactly(SERIE0 + ".tecnica.cargasDosBlocos");

        Serie semPercentual = serie("WORKING", 8, 8, CARGA, cluster(List.of(4, 4), 15).comCargasDosBlocos(List.of(DA_SERIE, pct(null))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(semPercentual)))))
                .containsExactly(SERIE0 + ".tecnica.cargasDosBlocos[1].percentual");
        assertThat(mensagemDeErro(conteudo(List.of(exercicio(semPercentual))), SERIE0 + ".tecnica.cargasDosBlocos[1].percentual"))
                .isEqualTo("Bloco 2: Percentual da WS entre 1 e 200.");

        Serie foraDaFaixa = serie("WORKING", 8, 8, CARGA, cluster(List.of(4, 4), 15).comCargasDosBlocos(List.of(pct(0), pct(201))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(foraDaFaixa))))).containsExactly(
                SERIE0 + ".tecnica.cargasDosBlocos[0].percentual", SERIE0 + ".tecnica.cargasDosBlocos[1].percentual");

        Serie modoErrado = serie("WORKING", 8, 8, CARGA, cluster(List.of(4, 4), 15)
                .comCargasDosBlocos(List.of(new CargaDaEtapa("OUTRO", 5), new CargaDaEtapa("DA_SERIE", 90))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(modoErrado))))).containsExactly(
                SERIE0 + ".tecnica.cargasDosBlocos[0].modo", SERIE0 + ".tecnica.cargasDosBlocos[1].percentual");
    }

    @Test
    void retomadasUmaPorPausaComMetaEscolhidaECargaObrigatoria() {
        Serie boa = serie("WORKING", 6, 8, CARGA, restPause(20, null, 2)
                .comRetomadas(List.of(new Retomada(2, 3, null, DA_SERIE), new Retomada(null, null, true, pct(90)))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(boa))))).isEmpty();
        // Sem pausas informadas vale uma.
        Serie umaPausa = serie("WORKING", 6, 8, CARGA, restPause(20, null, null).comRetomadas(List.of(new Retomada(2, 2, null, DA_SERIE))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(umaPausa))))).isEmpty();

        Serie aMais = serie("WORKING", 6, 8, CARGA, restPause(20, null, 1)
                .comRetomadas(List.of(new Retomada(2, 2, null, DA_SERIE), new Retomada(2, 2, null, DA_SERIE))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(aMais))))).containsExactly(SERIE0 + ".tecnica.retomadas");

        Serie problemas = serie("WORKING", 6, 8, CARGA, restPause(20, null, 3).comRetomadas(List.of(
                new Retomada(null, null, null, DA_SERIE),
                new Retomada(3, 2, null, null),
                new Retomada(2, 2, true, pct(250)))));
        assertThat(caminhosDeErro(conteudo(List.of(exercicio(problemas))))).containsExactlyInAnyOrder(
                SERIE0 + ".tecnica.retomadas[0].repsMin",
                SERIE0 + ".tecnica.retomadas[1].repsMax",
                SERIE0 + ".tecnica.retomadas[1].carga",
                SERIE0 + ".tecnica.retomadas[2].amrap",
                SERIE0 + ".tecnica.retomadas[2].carga.percentual");
        assertThat(mensagemDeErro(conteudo(List.of(exercicio(problemas))), SERIE0 + ".tecnica.retomadas[0].repsMin"))
                .isEqualTo("Retomada 1: Informe as repetições (exatas ou faixa) ou AMRAP.");
    }

    @Test
    void exercicioSemCargaNaoTemCargaPorBlocoNemRetomadaEmPercentual() {
        ExercicioPlano barra = new ExercicioPlano(UUID.randomUUID(), null, "Barra fixa", "LIVRE", null, null, true, "nenhuma",
                List.of(serie("WORKING", 8, 8, null, cluster(List.of(4, 4), 15).comCargasDosBlocos(List.of(DA_SERIE, DA_SERIE))),
                        serie("WORKING", 6, 8, null, restPause(20, null, 1).comRetomadas(List.of(new Retomada(2, 2, null, pct(90))))),
                        serie("WORKING", 6, 8, null, restPause(20, null, 1).comRetomadas(List.of(new Retomada(2, 2, null, DA_SERIE))))));
        assertThat(caminhosDeErro(conteudo(List.of(barra)))).containsExactly(
                BASE + "0].series[0].tecnica.cargasDosBlocos", BASE + "0].series[1].tecnica.retomadas");
    }

    @Test
    void cargaPorBlocoERetomadasNaoEntramNoPadraoDaMetodologia() {
        assertThat(cluster(List.of(4, 4), 15).comCargasDosBlocos(List.of(DA_SERIE, pct(90))).problemasDosValores())
                .containsKey("cargasDosBlocos");
        assertThat(restPause(20, null, 1).comRetomadas(List.of(new Retomada(2, 2, null, DA_SERIE))).problemasDosValores())
                .containsKey("retomadas");
        // Campos de outra técnica são ignorados.
        assertThat(Tecnica.dropSet(1, null, null, null).comCargasDosBlocos(List.of(pct(500))).problemas()).isEmpty();
    }

    // ---- Alternativas (troca "só hoje") ----

    @Test
    void alternativasAteTresSemRepetirDiferentesDoPrincipalComNome() {
        UUID principal = UUID.randomUUID();
        UUID a = UUID.randomUUID();
        UUID b = UUID.randomUUID();
        UUID c = UUID.randomUUID();
        UUID d = UUID.randomUUID();
        // Rascunho sem alternativa e três distintas: sem erro.
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal, alt(a), alt(b), alt(c)))))).isEmpty();
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal, alt(a), alt(b), alt(c), alt(d))))))
                .containsExactly(BASE + "0].alternativas");
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal, alt(a), alt(a))))))
                .containsExactly(BASE + "0].alternativas[1].exercicioId");
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal, alt(principal))))))
                .containsExactly(BASE + "0].alternativas[0].exercicioId");
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal, alt(null))))))
                .containsExactly(BASE + "0].alternativas[0].exercicioId");
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal,
                new ConteudoTreino.Alternativa(a, "  ", null)))))).containsExactly(BASE + "0].alternativas[0].nome");
        assertThat(caminhosDeErro(conteudo(List.of(comAlternativas(principal,
                new ConteudoTreino.Alternativa(a, "Leg press", "https://exemplo.com/video")))))).containsExactly(
                BASE + "0].alternativas[0].videoUrl");
    }

    @Test
    void alternativasConferemABibliotecaDaConsultoriaETipo() {
        UUID principal = UUID.randomUUID();
        UUID naBiblioteca = UUID.randomUUID();
        UUID cardio = UUID.randomUUID();
        UUID arquivadaOuAlheia = UUID.randomUUID();
        Map<UUID, br.com.treinos.api.biblioteca.Exercicio.Modalidade> biblioteca = Map.of(
                principal, br.com.treinos.api.biblioteca.Exercicio.Modalidade.MAQUINA,
                naBiblioteca, br.com.treinos.api.biblioteca.Exercicio.Modalidade.MAQUINA,
                cardio, br.com.treinos.api.biblioteca.Exercicio.Modalidade.CARDIO);
        ConteudoTreino conteudo = conteudo(List.of(comAlternativas(principal, alt(naBiblioteca), alt(cardio),
                alt(arquivadaOuAlheia))));
        // Com a biblioteca: id fora dela e cardio no lugar de carga são recusados; sem ela, nada é conferido.
        assertThat(validador.validar(conteudo, null, null, biblioteca, Set.of()).erros().stream()
                .map(ResultadoValidacao.Problema::caminho).toList())
                .containsExactly(BASE + "0].alternativas[1].exercicioId", BASE + "0].alternativas[2].exercicioId");
        assertThat(caminhosDeErro(conteudo)).isEmpty();
        // Cardio só por cardio: a alternativa de carga num exercício de cardio também é recusada.
        ExercicioPlano esteira = exercicioDeCardio(cardio(new Cardio(20, null, null, null, null)))
                .comAlternativas(List.of(alt(naBiblioteca), alt(cardio)));
        assertThat(validador.validar(conteudo(List.of(esteira)), null, null, biblioteca, Set.of()).erros().stream()
                .map(ResultadoValidacao.Problema::caminho).toList()).containsExactly(BASE + "0].alternativas[0].exercicioId");
    }

    @Test
    void exercicioPrincipalConfereABibliotecaDaConsultoria() {
        UUID naBiblioteca = UUID.randomUUID();
        UUID arquivado = UUID.randomUUID();
        UUID alheioOuInexistente = UUID.randomUUID();
        Map<UUID, br.com.treinos.api.biblioteca.Exercicio.Modalidade> biblioteca = Map.of(
                naBiblioteca, br.com.treinos.api.biblioteca.Exercicio.Modalidade.MAQUINA);
        ConteudoTreino conteudo = conteudo(List.of(comAlternativas(naBiblioteca), comAlternativas(arquivado),
                comAlternativas(alheioOuInexistente), comAlternativas(null)));
        ResultadoValidacao r = validador.validar(conteudo, null, null, biblioteca, Set.of(arquivado));
        // Fora da biblioteca: erro no campo do exercício, com mensagem fixa (sem o id); arquivado só avisa; nulo vale.
        assertThat(r.erros().stream().map(ResultadoValidacao.Problema::caminho).toList())
                .containsExactly(BASE + "2].exercicioId");
        assertThat(r.erros().get(0).mensagem()).doesNotContain(alheioOuInexistente.toString());
        assertThat(r.avisos().stream().map(ResultadoValidacao.Problema::caminho).toList()).contains(BASE + "1].exercicioId");
        // Sem biblioteca (quem importa e os testes), o id não é conferido.
        assertThat(caminhosDeErro(conteudo)).isEmpty();
    }

    @Test
    void alternativasSobrevivemAComSeriesAComGrupoUidEAUidsNovos() {
        UUID principal = UUID.randomUUID();
        ExercicioPlano ex = comAlternativas(principal, alt(UUID.randomUUID()), alt(UUID.randomUUID()));
        assertThat(ex.comSeries(UUID.randomUUID(), ex.series()).alternativas()).isEqualTo(ex.alternativas());
        assertThat(ex.comGrupoUid(UUID.randomUUID()).alternativas()).isEqualTo(ex.alternativas());
        assertThat(ex.comEquipamento("Polia").alternativas()).isEqualTo(ex.alternativas());
        assertThat(conteudo(List.of(ex)).comUidsNovos().sessoes().get(0).exercicios().get(0).alternativas())
                .isEqualTo(ex.alternativas());
    }

    private static ConteudoTreino.Alternativa alt(UUID exercicioId) {
        return new ConteudoTreino.Alternativa(exercicioId, "Alternativa fictícia", null);
    }

    private static ExercicioPlano comAlternativas(UUID exercicioId, ConteudoTreino.Alternativa... alternativas) {
        return new ExercicioPlano(UUID.randomUUID(), exercicioId, "Agachamento livre", "LIVRE", null, null, true, "kg",
                List.of(ws())).comAlternativas(List.of(alternativas));
    }

    // ---- Apoio ----

    private List<String> caminhosDeErro(ConteudoTreino conteudo) {
        ResultadoValidacao r = validador.validar(conteudo, null, null);
        return r.erros().stream().map(ResultadoValidacao.Problema::caminho).toList();
    }

    private String mensagemDeErro(ConteudoTreino conteudo, String caminho) {
        return validador.validar(conteudo, null, null).erros().stream().filter(e -> e.caminho().equals(caminho))
                .map(ResultadoValidacao.Problema::mensagem).findFirst().orElseThrow();
    }

    private static final Carga CARGA = Carga.de("CARGA_TRABALHO");

    private static Serie serie(String tipo, Integer repsMin, Integer repsMax, Carga carga, Tecnica tecnica) {
        return Serie.de(UUID.randomUUID(), tipo, repsMin, repsMax, carga).comTecnica(tecnica);
    }

    private static Serie serie(Tecnica tecnica) {
        return serie("WORKING", 6, 8, CARGA, tecnica);
    }

    private static Serie serieDoTipo(String tipo) {
        return serie(tipo, 6, 8, CARGA, null);
    }

    private static Serie ws() {
        return serie("WORKING", 3, 6, CARGA, null);
    }

    private static Serie cardio(Cardio cardio) {
        return serie(null, null, null, null, null).comCardio(cardio);
    }

    private static Tecnica restPause(Integer segundos, Integer respiracoes, Integer pausas) {
        return Tecnica.restPause(segundos, respiracoes, pausas);
    }

    private static Tecnica cluster(List<Integer> blocos, Integer segundos) {
        return Tecnica.cluster(blocos, segundos, null);
    }

    private static ExercicioPlano exercicio(Serie... series) {
        return new ExercicioPlano(UUID.randomUUID(), null, "Supino reto com barra", "LIVRE", null, null, true, "kg",
                List.of(series));
    }

    private static ExercicioPlano exercicioDeCardio(Serie... series) {
        return new ExercicioPlano(UUID.randomUUID(), null, "Esteira", "CARDIO", null, null, null, "nenhuma",
                List.of(series));
    }

    private static ExercicioPlano execucao(String cadencia, Integer isometria) {
        return new ExercicioPlano(UUID.randomUUID(), null, "Agachamento livre", "LIVRE", null, null, true, "kg",
                List.of(ws()), cadencia, isometria, null);
    }

    private static Grupo grupo(String tecnica, Integer descansoApos, Integer voltas) {
        return new Grupo(UUID.randomUUID(), tecnica, descansoApos, voltas);
    }

    private static ExercicioPlano noGrupo(Grupo g) {
        return new ExercicioPlano(UUID.randomUUID(), null, "Rosca direta", "LIVRE", null, null, true, "kg",
                List.of(ws()), null, null, g.uid());
    }

    private static ExercicioPlano solto() {
        return exercicio(ws());
    }

    private static ConteudoTreino conteudo(List<ExercicioPlano> exercicios) {
        return conteudoComGrupos(exercicios, null);
    }

    private static ConteudoTreino conteudoComGrupos(List<ExercicioPlano> exercicios, List<Grupo> grupos) {
        return new ConteudoTreino(null, null, List.of(
                new Sessao(UUID.randomUUID(), "Treino A", 1, "TREINO", null, null, null, exercicios, grupos),
                new Sessao(UUID.randomUUID(), "Descanso", 7, "DESCANSO", null, null, null, List.of())));
    }

    /** Mesmo conteúdo de {@link #conteudo}, com a metodologia padrão copiada no plano. */
    private static ConteudoTreino conteudoComMetodologia(List<ExercicioPlano> exercicios) {
        return conteudo(exercicios).comMetodologia(new ConteudoTreino.Metodologia(null, "M", ConfiguracaoConsultoria.padrao()));
    }
}
