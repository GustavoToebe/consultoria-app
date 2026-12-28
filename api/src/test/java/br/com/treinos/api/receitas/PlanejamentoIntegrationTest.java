package br.com.treinos.api.receitas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.treino.ConteudoTreino;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;

@AutoConfigureMockMvc
class PlanejamentoIntegrationTest extends AbstractIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    ApiDeTeste api;
    JsonNode treinador;
    UUID aluno;

    @BeforeEach void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno fictício de planejamento");
    }

    private JsonNode modelo(String tipo, Object conteudo) throws Exception {
        return api.post("/receitas", treinador, Map.of("tipo", tipo, "nome", "Modelo fictício", "conteudo", conteudo), 200);
    }
    private JsonNode aplicar(JsonNode modelo, UUID aluno) throws Exception {
        return api.post("/receitas/" + modelo.get("id").asString() + "/aplicar", treinador,
                Map.of("alunoId", aluno, "titulo", "Cópia fictícia"), 200);
    }
    private JsonNode plano(JsonNode aplicado) throws Exception {
        return api.get("/planos-treino/" + aplicado.get("planoId").asString(), treinador, 200);
    }

    @Test void crudPastasEModelosTemIsolamentoEConflito() throws Exception {
        var outra = api.novoTreinador();
        var pasta = api.post("/pastas-modelos", treinador, Map.of("nome", "Base"), 200);
        String pastaId = pasta.get("id").asString();
        var r = api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Semana", "conteudo", ApiDeTeste.treino().conteudo(), "pastaId", pastaId), 200);
        String id = r.get("id").asString();
        assertThat(api.get("/pastas-modelos", outra, 200)).isEmpty();
        api.get("/receitas/" + id, outra, 404);
        api.delete("/receitas/" + id, outra, 404);
        api.delete("/pastas-modelos/" + pastaId, outra, 404);
        api.post("/receitas", outra, Map.of("tipo", "PLANO_TREINO", "nome", "Inválido", "conteudo", ApiDeTeste.treino().conteudo(), "pastaId", pastaId), 404);
        var edicao = Map.of("nome", "Semana editada", "conteudo", r.get("conteudo"), "versao", r.get("versao").asLong());
        api.put("/receitas/" + id + "/conteudo", treinador, edicao, 200);
        api.put("/receitas/" + id + "/conteudo", treinador, edicao, 409);
        var copia = api.post("/receitas/" + id + "/duplicar", treinador, null, 200);
        assertThat(copia.get("id")).isNotEqualTo(r.get("id"));
        assertThat(copia.get("pastaId").asString()).isEqualTo(pastaId);
        api.put("/pastas-modelos/" + pastaId, treinador, Map.of("nome", "Renomeada", "versao", pasta.get("versao").asLong()), 200);
        api.put("/pastas-modelos/" + pastaId, treinador, Map.of("nome", "Outra aba", "versao", pasta.get("versao").asLong()), 409);
        api.delete("/pastas-modelos/" + pastaId, treinador, 204);
        assertThat(api.get("/receitas/" + id, treinador, 200).get("pastaId").isNull()).isTrue();
    }

    @Test void descricaoDoModeloDeTreinoEDietaPeloConteudo() throws Exception {
        for (String tipo : new String[] {"PLANO_TREINO", "PLANO_DIETA"}) {
            Object conteudo = tipo.equals("PLANO_TREINO") ? ApiDeTeste.treino().conteudo() : java.util.Map.of("refeicoes", java.util.List.of());
            var r = modelo(tipo, conteudo);
            String rota = "/receitas/" + r.get("id").asString() + "/conteudo";
            var corpo = new java.util.HashMap<String, Object>(Map.of("nome", "Modelo", "conteudo", r.get("conteudo")));
            corpo.put("versao", r.get("versao").asLong());
            corpo.put("descricao", "  Texto fictício  ");
            var salvo = api.put(rota, treinador, corpo, 200);
            assertThat(salvo.get("descricao").asString()).isEqualTo("Texto fictício");
            corpo.remove("descricao");
            corpo.put("versao", salvo.get("versao").asLong());
            corpo.put("nome", "Modelo renomeado");
            salvo = api.put(rota, treinador, corpo, 200);
            assertThat(salvo.get("descricao").asString()).isEqualTo("Texto fictício");
            corpo.put("versao", salvo.get("versao").asLong());
            corpo.put("descricao", "x".repeat(301));
            api.put(rota, treinador, corpo, 400);
            corpo.put("descricao", "");
            assertThat(api.put(rota, treinador, corpo, 200).get("descricao").isNull()).isTrue();
        }
    }

    @Test void aplicarCopiaUidsEMetodologiaSemAlterarAlunosAoEditarOuExcluirModelo() throws Exception {
        var metodologia = modelo("METODOLOGIA", ConfiguracaoConsultoria.padrao());
        var treino = ApiDeTeste.treino().conteudo();
        var conteudo = new ConteudoTreino(treino.objetivo(), treino.orientacoes(), treino.sessoes(),
                new ConteudoTreino.Metodologia(UUID.fromString(metodologia.get("id").asString()), "Método fictício", ConfiguracaoConsultoria.padrao()));
        var modelo = modelo("PLANO_TREINO", conteudo);
        var a = aplicar(modelo, aluno);
        var b = aplicar(modelo, api.criarAluno(treinador, "Outro aluno fictício"));
        var planoA = plano(a); var planoB = plano(b);
        assertThat(planoA.at("/rascunho/sessoes/0/uid")).isNotEqualTo(planoB.at("/rascunho/sessoes/0/uid"));
        assertThat(planoA.at("/rascunho/sessoes/0/exercicios/0/series/0/uid")).isNotEqualTo(modelo.at("/conteudo/sessoes/0/exercicios/0/series/0/uid"));
        String id = a.get("planoId").asString();
        api.post("/planos-treino/" + id + "/publicar", treinador, Map.of("versao", planoA.at("/plano/versao").asLong(), "confirmarAvisos", true), 200);
        api.put("/receitas/" + modelo.get("id").asString() + "/conteudo", treinador,
                Map.of("nome", "Modelo alterado", "conteudo", new ConteudoTreino("Mudou", null, List.of()), "versao", modelo.get("versao").asLong()), 200);
        api.delete("/receitas/" + metodologia.get("id").asString(), treinador, 204);
        api.delete("/receitas/" + modelo.get("id").asString(), treinador, 204);
        assertThat(plano(a).get("rascunho")).isEqualTo(planoA.get("rascunho"));
        assertThat(api.get("/planos-treino/" + id + "/versoes/1", treinador, 200).at("/conteudo/metodologia/nome").asString()).isEqualTo("Método fictício");
        var loginAluno = api.convidarEEntrar(treinador, aluno);
        assertThat(api.get("/aluno/painel", loginAluno, 200).at("/configuracao/tipoTrabalho").asString()).isEqualTo("WS");
    }

    @Test void todoPlanoDeTreinoNasceComAPrimeiraMetodologiaDaConsultoria() throws Exception {
        var padrao = api.get("/receitas?tipo=METODOLOGIA", treinador, 200).get(0);
        var vazio = api.post("/alunos/" + aluno + "/planos-treino", treinador, Map.of("titulo", "Plano vazio fictício"), 200);
        assertThat(vazio.at("/rascunho/metodologia/id").asString()).isEqualTo(padrao.get("id").asString());
        assertThat(vazio.at("/rascunho/metodologia/configuracao/tipos/2/nome").asString()).isEqualTo("WS");
        assertThat(vazio.at("/rascunho/metodologia/configuracao/tipos/2/papel").asString()).isEqualTo("TRABALHO");

        // Modelo de semana sem metodologia e pacote: o plano aplicado também recebe a padrão.
        var semana = aplicar(modelo("PLANO_TREINO", ApiDeTeste.treino().conteudo()), aluno);
        assertThat(plano(semana).at("/rascunho/metodologia/id").asString()).isEqualTo(padrao.get("id").asString());
        var pacote = aplicar(modelo("PASTA_PLANO", Map.of("planos", List.of(
                Map.of("titulo", "Semana fictícia", "treino", ApiDeTeste.treino().conteudo())))), aluno);
        var doPacote = api.get("/alunos/" + aluno + "/planos-treino", treinador, 200);
        var idDoPacote = doPacote.valueStream().filter(p -> p.get("pastaId").asString().equals(pacote.get("pastaId").asString()))
                .findFirst().orElseThrow().get("id").asString();
        assertThat(api.get("/planos-treino/" + idDoPacote, treinador, 200).at("/rascunho/metodologia/id").asString())
                .isEqualTo(padrao.get("id").asString());
    }

    /** O aquecimento de antes da regra (23/12): abre, aplica e se organiza; o que é novo é recusado com a frase do campo. */
    @Test void aquecimentoComDescansoAntigoAplicaEPublicaEOModeloDeSeriesNovoERecusado() throws Exception {
        var aquecimento = ConteudoTreino.Serie.de(UUID.randomUUID(), "WARM_UP", 10, 15, null).comDescanso(60);
        var antigo = ApiDeTeste.treino().conteudo().comExercicios(e -> e.comSeries(e.uid(),
                java.util.stream.Stream.concat(java.util.stream.Stream.of(aquecimento.comUid(UUID.randomUUID())), e.series().stream()).toList()));
        // O modelo de semana guarda como veio (é o rascunho); a cópia do aluno nasce certa, avulsa ou no pacote.
        var semana = modelo("PLANO_TREINO", antigo);
        assertThat(semana.at("/conteudo/sessoes/0/exercicios/0/series/0/descansoSegundos").asInt()).isEqualTo(60);
        var copia = plano(aplicar(semana, aluno));
        assertThat(copia.at("/rascunho/sessoes/0/exercicios/0/series/0/tipo").asString()).isEqualTo("WARM_UP");
        assertThat(copia.at("/rascunho/sessoes/0/exercicios/0/series/0/descansoSegundos").isNull()).isTrue();
        var pacote = aplicar(modelo("PASTA_PLANO", Map.of("planos", List.of(Map.of("titulo", "Semana fictícia", "treino", antigo)))), aluno);
        for (JsonNode p : api.get("/alunos/" + aluno + "/planos-treino", treinador, 200)) {
            if (!p.get("pastaId").asString().equals(pacote.get("pastaId").asString())) continue;
            assertThat(api.get("/planos-treino/" + p.get("id").asString(), treinador, 200)
                    .at("/rascunho/sessoes/0/exercicios/0/series/0/descansoSegundos").isNull()).isTrue();
        }

        // O rascunho aceita, a publicação recusa no campo.
        String id = copia.at("/plano/id").asString();
        var salvo = api.put("/planos-treino/" + id + "/rascunho", treinador, Map.of("titulo", "Plano fictício",
                "conteudo", antigo.comMetodologia(new ConteudoTreino.Metodologia(null, "M", ConfiguracaoConsultoria.padrao())),
                "versao", copia.at("/plano/versao").asLong()), 200);
        var recusa = api.post("/planos-treino/" + id + "/publicar", treinador,
                Map.of("versao", salvo.at("/plano/versao").asLong(), "confirmarAvisos", true), 422);
        assertThat(recusa.toString()).contains("Aquecimento não leva descanso").contains("series[0].descansoSegundos");

        var series = Map.of("series", List.of(aquecimento));
        var r = api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Séries fictícias", "conteudo", series), 400);
        assertThat(r.toString()).contains("Aquecimento não leva descanso");
        var certa = api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Séries fictícias",
                "conteudo", Map.of("series", List.of(aquecimento.comDescanso(null)))), 200);
        api.put("/receitas/" + certa.get("id").asString(), treinador, Map.of("tipo", "SERIES", "nome", "Séries fictícias", "conteudo", series), 400);
    }

    @Test void consultoriaSemMetodologiaDeixaOPlanoSemEOPainelUsaOPadrao() throws Exception {
        for (JsonNode m : api.get("/receitas?tipo=METODOLOGIA", treinador, 200)) {
            api.delete("/receitas/" + m.get("id").asString(), treinador, 204);
        }
        api.publicarTreino(treinador, aluno, ApiDeTeste.treino().conteudo());
        var padrao = ConfiguracaoConsultoria.padrao();
        var login = api.convidarEEntrar(treinador, aluno);
        var painel = api.get("/aluno/painel", login, 200);
        assertThat(painel.at("/treino/conteudo/sessoes")).isNotEmpty();
        assertThat(painel.at("/treino/conteudo/metodologia").isNull() || painel.at("/treino/conteudo/metodologia").isMissingNode()).isTrue();
        var configuracao = painel.get("configuracao");
        assertThat(configuracao.get("tipoTrabalho").asString()).isEqualTo(padrao.tipoTrabalho());
        assertThat(configuracao.get("arredondamentoKg").decimalValue()).isEqualByComparingTo(padrao.arredondamentoKg());
    }

    /** Planejamento é o molde: a cópia do aluno e o modelo não se afetam, em nenhum dos dois sentidos. */
    @Test void mudarACopiaDoAlunoNaoAlteraOModeloEMudarOModeloNaoAlteraACopia() throws Exception {
        var modelo = modelo("PLANO_TREINO", ApiDeTeste.treino().conteudo());
        String modeloId = modelo.get("id").asString();
        String nomeOriginal = modelo.at("/conteudo/sessoes/0/exercicios/0/nome").asString();
        var aplicado = aplicar(modelo, aluno);
        String planoId = aplicado.get("planoId").asString();
        var copia = plano(aplicado);
        assertThat(copia.at("/rascunho/sessoes/0/exercicios/0/nome").asString()).isEqualTo(nomeOriginal);

        // 1) Muda o nome do exercício na cópia do aluno e publica: o modelo continua igual.
        var conteudoDoAluno = copia.get("rascunho").deepCopy();
        ((ObjectNode) conteudoDoAluno.at("/sessoes/0/exercicios/0")).put("nome", "Exercício só deste aluno");
        var salvo = api.put("/planos-treino/" + planoId + "/rascunho", treinador,
                ApiDeTeste.rascunho("Cópia do aluno", conteudoDoAluno, copia.at("/plano/versao").asLong()), 200);
        api.post("/planos-treino/" + planoId + "/publicar", treinador,
                Map.of("versao", salvo.at("/plano/versao").asLong(), "confirmarAvisos", true), 200);
        var modeloDepois = api.get("/receitas/" + modeloId, treinador, 200);
        assertThat(modeloDepois.get("conteudo")).isEqualTo(modelo.get("conteudo"));
        assertThat(modeloDepois.at("/conteudo/sessoes/0/exercicios/0/nome").asString()).isEqualTo(nomeOriginal);

        // 2) Inverso: muda o modelo e a cópia do aluno (rascunho e versão publicada) não muda.
        var conteudoDoModelo = modeloDepois.get("conteudo").deepCopy();
        ((ObjectNode) conteudoDoModelo.at("/sessoes/0/exercicios/0")).put("nome", "Exercício só do modelo");
        api.put("/receitas/" + modeloId + "/conteudo", treinador,
                Map.of("nome", "Modelo fictício", "conteudo", conteudoDoModelo, "versao", modeloDepois.get("versao").asLong()), 200);
        var alunoDepois = api.get("/planos-treino/" + planoId, treinador, 200);
        assertThat(alunoDepois.at("/rascunho/sessoes/0/exercicios/0/nome").asString()).isEqualTo("Exercício só deste aluno");
        assertThat(alunoDepois.get("rascunho")).isEqualTo(conteudoDoAluno);
        assertThat(api.get("/planos-treino/" + planoId + "/versoes/1", treinador, 200)
                .at("/conteudo/sessoes/0/exercicios/0/nome").asString()).isEqualTo("Exercício só deste aluno");
    }

    @Test void pastaModeloAplicaTreinoEDietaComoRascunhosIndependentes() throws Exception {
        var dieta = Map.of("refeicoes", List.of(), "orientacoes", List.of(), "suplementacao", List.of());
        var m = modelo("PASTA_PLANO", Map.of("planos", List.of(Map.of("titulo", "Semana fictícia", "treino", ApiDeTeste.treino().conteudo()), Map.of("titulo", "Dieta fictícia", "dieta", dieta))));
        var aplicada = aplicar(m, aluno);
        var treinos = api.get("/alunos/" + aluno + "/planos-treino", treinador, 200);
        var dietas = api.get("/alunos/" + aluno + "/planos-dieta", treinador, 200);
        assertThat(treinos).hasSize(1); assertThat(dietas).hasSize(1);
        assertThat(treinos.get(0).get("pastaId")).isEqualTo(aplicada.get("pastaId"));
        assertThat(dietas.get(0).get("ativo").asBoolean()).isFalse();
        var salvo = api.post("/pastas/" + aplicada.get("pastaId").asString() + "/salvar-como-modelo", treinador, Map.of("nome", "Pacote salvo"), 200);
        assertThat(salvo.at("/conteudo/planos")).hasSize(2);
        api.delete("/pastas/" + aplicada.get("pastaId").asString(), treinador, 204);
        assertThat(api.get("/alunos/" + aluno + "/pastas", treinador, 200)).isEmpty();
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", treinador, 200)).isEmpty();
        assertThat(api.get("/alunos/" + aluno + "/planos-dieta", treinador, 200)).isEmpty();
        assertThat(api.get("/receitas/" + salvo.get("id").asString(), treinador, 200).at("/conteudo/planos")).hasSize(2);
    }

    @Test void pastaModeloComMobilidadeAplicaSalvaEExigeExatamenteUmTipo() throws Exception {
        var mob = Map.of("secoes", List.of(Map.of("titulo", "Alongamentos", "itens", List.of(Map.of("nome", "Gato e vaca", "videoUrl", "  https://youtu.be/tsGPYSQbZx4  ")))));
        var m = modelo("PASTA_PLANO", Map.of("planos", List.of(Map.of("titulo", "Mobilidade fictícia", "mobilidade", mob))));
        // O pacote grava o link já limpo, como o modelo de mobilidade avulso.
        assertThat(m.at("/conteudo/planos/0/mobilidade/secoes/0/itens/0/videoUrl").asString()).isEqualTo("https://youtu.be/tsGPYSQbZx4");
        var aplicada = aplicar(m, aluno);
        var lista = api.get("/alunos/" + aluno + "/planos-mobilidade", treinador, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("pastaId")).isEqualTo(aplicada.get("pastaId"));
        var rascunho = api.get("/planos-mobilidade/" + lista.get(0).get("id").asString(), treinador, 200);
        assertThat(rascunho.at("/rascunho/secoes/0/itens/0/uid").asString()).isNotBlank();
        var salvo = api.post("/pastas/" + aplicada.get("pastaId").asString() + "/salvar-como-modelo", treinador,
                Map.of("nome", "Pacote com mobilidade"), 200);
        assertThat(salvo.at("/conteudo/planos")).hasSize(1);
        assertThat(salvo.at("/conteudo/planos/0/mobilidade/secoes/0/itens/0/nome").asString()).isEqualTo("Gato e vaca");
        // Dois tipos no mesmo plano, ou nenhum, são recusados.
        var treino = ApiDeTeste.treino().conteudo();
        api.post("/receitas", treinador, Map.of("tipo", "PASTA_PLANO", "nome", "Inválido", "conteudo",
                Map.of("planos", List.of(Map.of("titulo", "Dois", "treino", treino, "mobilidade", mob)))), 400);
        api.post("/receitas", treinador, Map.of("tipo", "PASTA_PLANO", "nome", "Inválido", "conteudo",
                Map.of("planos", List.of(Map.of("titulo", "Nenhum")))), 400);
        // Mobilidade sem seção não entra no pacote.
        api.post("/receitas", treinador, Map.of("tipo", "PASTA_PLANO", "nome", "Inválido", "conteudo",
                Map.of("planos", List.of(Map.of("titulo", "Vazia", "mobilidade", Map.of("secoes", List.of()))))), 400);
    }

    @Test void excluirPlanoPreservaPublicacaoEDesativaSemExporAOutros() throws Exception {
        var treino = ApiDeTeste.treino();
        var publicado = api.publicarTreino(treinador, aluno, treino.conteudo());
        String id = publicado.at("/plano/id").asString();
        var loginAluno = api.convidarEEntrar(treinador, aluno);
        var versao = api.get("/planos-treino/" + id + "/versoes/1", treinador, 200);
        var registro = Map.of("id", UUID.randomUUID(), "planoVersaoId", versao.get("id").asString(),
                "sessaoUid", treino.sessaoUid(), "exercicioUid", treino.exercicioUid(), "serieUid", treino.wsUid(),
                "data", java.time.LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA), "concluida", true,
                "alteradoNoAparelhoEm", java.time.Instant.now());
        var lote = api.post("/aluno/execucoes/lote", loginAluno, Map.of("registros", List.of(registro)), 200);
        assertThat(lote.at("/resultados/0/situacao").asString()).isEqualTo("ACEITO");
        api.delete("/planos-treino/" + id, api.novoTreinador(), 404);
        api.delete("/planos-treino/" + id, treinador, 204);
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", treinador, 200)).isEmpty();
        assertThat(api.get("/planos-treino/" + id + "/versoes/1", treinador, 200).get("conteudo")).isNotNull();
        assertThat(api.get("/alunos/" + aluno + "/execucoes", treinador, 200)).hasSize(1);
        assertThat(api.get("/aluno/execucoes", loginAluno, 200)).hasSize(1);
        var removido = api.get("/planos-treino/" + id, treinador, 200);
        assertThat(removido.at("/plano/ativo").asBoolean()).isFalse();
        api.post("/planos-treino/" + id + "/publicar", treinador, Map.of("versao", removido.at("/plano/versao").asLong(), "confirmarAvisos", true), 400);
    }

    @Test void rejeitaConteudoInvalidoEAlunoNaoPodeGerenciarModelos() throws Exception {
        api.post("/receitas", treinador, Map.of("tipo", "METODOLOGIA", "nome", "Inválido", "conteudo", Map.of()), 400);
        api.post("/receitas", treinador, Map.of("tipo", "SESSAO_TREINO", "nome", "Inválido", "conteudo", ApiDeTeste.treino().conteudo()), 400);
        api.post("/receitas", treinador, Map.of("tipo", "REFEICAO", "nome", "Inválido", "conteudo", Map.of("refeicoes", List.of())), 400);
        // Modelo de séries: cada série passa pelas regras da série (tipo obrigatório, esforço, técnica).
        api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Inválido", "conteudo",
                Map.of("series", List.of(Map.of("repsMin", 3, "repsMax", 6)))), 400);
        api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Inválido", "conteudo", Map.of("series",
                List.of(Map.of("tipo", "WORKING", "esforco", Map.of("rir", 11))))), 400);
        api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Série boa", "conteudo", Map.of("series",
                List.of(Map.of("tipo", "WORKING", "repsMin", 3, "repsMax", 6, "carga", Map.of("modo", "CARGA_TRABALHO"),
                        "esforco", Map.of("rir", 1),
                        "tecnica", Map.of("tipo", "REST_PAUSE", "pausaSegundos", 20, "pausas", 1))))), 200);
        // Série de cardio (com prescrição de cardio) entra sem tipo.
        api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Cardio do treinador", "conteudo", Map.of("series",
                List.of(Map.of("cardio", Map.of("duracaoMin", 30, "zona", 2))))), 200);
        api.post("/receitas", treinador, Map.of("tipo", "PASTA_PLANO", "nome", "Inválido", "conteudo", Map.of("planos", List.of(Map.of("titulo", "Sem conteúdo")))), 400);
        var login = api.convidarEEntrar(treinador, aluno);
        api.get("/pastas-modelos", login, 403);
        api.get("/receitas", login, 403);
    }

    @Test void descricaoDoModeloVaiAte300EFicaForaDoPlanoAplicado() throws Exception {
        var conteudo = ApiDeTeste.treino().conteudo();
        String descricao = "d".repeat(300);
        var criado = api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Com descrição", "descricao", descricao, "conteudo", conteudo), 200);
        assertThat(criado.get("descricao").asString()).isEqualTo(descricao);
        api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Longa", "descricao", descricao + "d", "conteudo", conteudo), 400);
        var aplicado = aplicar(criado, aluno);
        assertThat(plano(aplicado).toString()).doesNotContain(descricao);
    }

    @Test void modeloDeMobilidadeGuardaItensComVideoValidadoEAplicaComoRascunho() throws Exception {
        var item = Map.of("nome", "Lunge Stretch", "prescricao", "2 x 20s cada lado", "videoUrl", "https://www.youtube.com/watch?v=tsGPYSQbZx4");
        var conteudo = Map.of("orientacoes", "Podem ser feitos todos os dias.", "secoes", List.of(Map.of("titulo", "Alongamentos", "itens", List.of(item))));
        var criado = modelo("MOBILIDADE", conteudo);
        assertThat(criado.get("conteudo").get("secoes").get(0).get("itens").get(0).get("nome").asString()).isEqualTo("Lunge Stretch");
        assertThat(api.get("/receitas?tipo=MOBILIDADE", treinador, 200))
                .hasSize(SemanasPadrao.mobilidades().size() + 1);
        var aplicada = aplicar(criado, aluno);
        assertThat(aplicada.get("tipo").asString()).isEqualTo("mobilidade");
        var plano = api.get("/planos-mobilidade/" + aplicada.get("planoId").asString(), treinador, 200);
        assertThat(plano.at("/plano/pastaId").asString()).isEqualTo(aplicada.get("pastaId").asString());
        assertThat(plano.at("/rascunho/secoes/0/itens/0/uid").asString()).isNotBlank();
        assertThat(plano.at("/plano/ativo").asBoolean()).isFalse();
        var semVideo = Map.of("secoes", List.of(Map.of("titulo", "Mobilidade", "itens", List.of(Map.of("nome", "Item sem vídeo")))));
        modelo("MOBILIDADE", semVideo);
        var videoRuim = Map.of("secoes", List.of(Map.of("titulo", "X", "itens", List.of(Map.of("nome", "Item", "videoUrl", "https://exemplo.com/v")))));
        api.post("/receitas", treinador, Map.of("tipo", "MOBILIDADE", "nome", "Inválido", "conteudo", videoRuim), 400);
        api.post("/receitas", treinador, Map.of("tipo", "MOBILIDADE", "nome", "Inválido", "conteudo", Map.of("secoes", List.of())), 400);
        api.get("/receitas?tipo=MOBILIDADE", api.novoTreinador(), 200);
    }

    @Test void modeloDeMobilidadeGravaVideoLimpoEVazioComoNulo() throws Exception {
        var itens = List.of(Map.of("nome", "Com espaços", "videoUrl", "  https://youtu.be/tsGPYSQbZx4  "),
                Map.of("nome", "Vazio", "videoUrl", ""));
        var criado = modelo("MOBILIDADE", Map.of("secoes", List.of(Map.of("titulo", "Alongamentos", "itens", itens))));
        var gravados = criado.get("conteudo").get("secoes").get(0).get("itens");
        assertThat(gravados.get(0).get("videoUrl").asString()).isEqualTo("https://youtu.be/tsGPYSQbZx4");
        assertThat(gravados.get(1).get("videoUrl").isNull()).isTrue();
        var lido = api.get("/receitas/" + criado.get("id").asString(), treinador, 200);
        assertThat(lido.get("conteudo").get("secoes").get(0).get("itens").get(0).get("videoUrl").asString())
                .isEqualTo("https://youtu.be/tsGPYSQbZx4");
    }

    @Test void aplicarRejeitaDestinoDeOutroAlunoOuConsultoriaSemCriarPlanos() throws Exception {
        var m = modelo("PLANO_TREINO", ApiDeTeste.treino().conteudo());
        var outroAluno = api.criarAluno(treinador, "Aluno fictício destino");
        var pasta = api.post("/alunos/" + outroAluno + "/pastas", treinador, Map.of("titulo", "Outra pasta"), 200);
        api.post("/receitas/" + m.get("id").asString() + "/aplicar", treinador, Map.of("alunoId", aluno, "pastaId", pasta.get("id").asString(), "titulo", "Inválido"), 404);
        var outro = api.novoTreinador(); var externo = api.criarAluno(outro, "Aluno externo fictício");
        api.post("/receitas/" + m.get("id").asString() + "/aplicar", treinador, Map.of("alunoId", externo, "titulo", "Inválido"), 404);
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", treinador, 200)).isEmpty();
        assertThat(api.get("/alunos/" + aluno + "/pastas", treinador, 200)).isEmpty();
    }
}
