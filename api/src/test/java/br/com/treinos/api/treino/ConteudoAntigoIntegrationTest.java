package br.com.treinos.api.treino;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Conteúdo gravado antes do perfil de resistência continua abrindo. O JSON é o que a versão anterior gravava, escrito direto
 * na coluna por JDBC (nunca pelo serviço atual). Só dados fictícios.
 */
@AutoConfigureMockMvc
class ConteudoAntigoIntegrationTest extends AbstractIntegrationTest {

    /** Sem {@code perfilDeResistencia} e com as chaves nulas que o serviço anterior escrevia. */
    private static final String TREINO_ANTIGO = """
            {"objetivo": "Objetivo fictício", "orientacoes": null, "sessoes": [
              {"uid": "$SESSAO", "nome": "Segunda - Costas", "diaSemana": 1, "tipo": "TREINO", "frequenciaSemanal": null,
               "observacao": null, "cardio": null, "grupos": [], "exercicios": [
                {"uid": "$EXERCICIO", "exercicioId": "$BIBLIOTECA", "nome": "Remada fictícia antiga", "modalidade": "MAQUINA",
                 "videoUrl": null, "observacao": "Observação fictícia", "progressao": true, "unidade": "kg",
                 "cadencia": null, "isometriaSegundos": null, "grupoUid": null, "series": [
                  {"uid": "$WS", "tipo": "WORKING", "repsMin": 6, "repsMax": 8, "amrap": null,
                   "carga": {"modo": "CARGA_TRABALHO", "percentualMin": null, "percentualMax": null},
                   "esforco": null, "descansoSegundos": 120, "tecnica": null, "cardio": null, "alvoExtra": null},
                  {"uid": "$BACKOFF", "tipo": "BACK_OFF", "repsMin": 10, "repsMax": 12, "amrap": null,
                   "carga": {"modo": "PERCENTUAL_WS", "percentualMin": 85, "percentualMax": null},
                   "esforco": null, "descansoSegundos": null, "tecnica": null, "cardio": null, "alvoExtra": null}]}]},
              {"uid": "$DESCANSO", "nome": "Domingo - Off", "diaSemana": 7, "tipo": "DESCANSO", "frequenciaSemanal": null,
               "observacao": null, "cardio": null, "grupos": [], "exercicios": []}]}
            """;

    /** A montagem de uma série registrada com a alavanca antiga, e a mesma máquina sem ela. */
    private static final String MONTAGEM = """
            {"aparelhoId": "maquina-ficticia", "apelido": "Remada fictícia", "ajustes": [{"nome": "Banco", "posicao": 4, "limite": null}],
             "esquerdo": [], "direito": [], "perfil": $PERFIL}
            """;
    private static final String COM_ALAVANCA = MONTAGEM.replace("$PERFIL", "{\"id\": \"pos-5\", \"rotulo\": \"5\"}");
    private static final String SEM_ALAVANCA = MONTAGEM.replace("$PERFIL", "null");

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;
    private UUID biblioteca;
    private final UUID sessao = UUID.randomUUID();
    private final UUID exercicio = UUID.randomUUID();
    private final UUID ws = UUID.randomUUID();
    private final UUID backOff = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    private record Plano(String id, String versaoId, ObjectNode conteudo) {
    }

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Antigo");
        biblioteca = api.criarExercicio(treinador, "Remada fictícia antiga");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    @Test
    void treinoPublicadoSemAChaveAbreNoPainelDoTreinadorENoPacoteDoAluno() throws Exception {
        // O equipamento só existe na versão publicada: é a publicação que o copia da biblioteca.
        Plano p = gravarAntigo(true, c -> exercicioDe(c).put("equipamento", "Polia fictícia"));
        assertThat(colunaDaVersao(p, 1)).contains("Remada fictícia antiga").doesNotContain("perfilDeResistencia");
        JsonNode sessoes = p.conteudo().get("sessoes");

        assertThat(api.get("/planos-treino/" + p.id(), treinador, 200).get("rascunho").get("sessoes")).isEqualTo(sessoes);
        assertThat(api.get("/planos-treino/" + p.id() + "/versoes/1", treinador, 200).get("conteudo").get("sessoes"))
                .isEqualTo(sessoes);
        // Os dois caminhos do pacote: o app antigo (que passa por semPerfilDeResistencia) e o que conhece o perfil.
        for (String consulta : List.of("", "?perfilDeResistencia=true")) {
            JsonNode treino = api.get("/aluno/painel" + consulta, aluno, 200).get("treino");
            assertThat(treino.get("versaoId").asString()).isEqualTo(p.versaoId());
            assertThat(treino.get("conteudo").get("sessoes")).isEqualTo(sessoes);
        }
    }

    @Test
    void rascunhoAntigoAbreEPublica() throws Exception {
        Plano p = gravarAntigo(false, c -> {
        });

        JsonNode aberto = api.get("/planos-treino/" + p.id(), treinador, 200);
        assertThat(aberto.get("rascunho").get("sessoes")).isEqualTo(p.conteudo().get("sessoes"));
        assertThat(api.get("/aluno/painel", aluno, 200).get("treino").isNull()).isTrue();

        publicar(p.id(), aberto.get("plano").get("versao").asLong());
        JsonNode doAluno = api.get("/aluno/painel?perfilDeResistencia=true", aluno, 200).get("treino").get("conteudo");
        assertThat(doAluno.get("sessoes")).isEqualTo(p.conteudo().get("sessoes"));
    }

    @Test
    void modeloAntigoDoPlanejamentoEAplicadoEPublicado() throws Exception {
        UUID modelo = UUID.randomUUID();
        ObjectNode conteudo = antigo(criarPlano().get("rascunho").get("metodologia"));
        jdbc.update("insert into receita (id, consultoria_id, tipo, nome, conteudo, ordem) "
                        + "select ?, consultoria_id, 'PLANO_TREINO', 'Modelo antigo fictício', cast(? as jsonb), 99 from aluno where id = ?",
                modelo, conteudo.toString(), alunoId);
        assertThat(api.get("/receitas/" + modelo, treinador, 200).get("conteudo").get("sessoes"))
                .isEqualTo(conteudo.get("sessoes"));

        JsonNode aplicado = api.post("/receitas/" + modelo + "/aplicar", treinador,
                Map.of("alunoId", alunoId.toString(), "titulo", "Do modelo antigo"), 200);
        String planoId = aplicado.get("planoId").asString();
        JsonNode aberto = api.get("/planos-treino/" + planoId, treinador, 200);
        // Aplicar sorteia uids novos; o resto é igual.
        assertThat(semUids(aberto.get("rascunho").get("sessoes"))).isEqualTo(semUids(conteudo.get("sessoes")));

        publicar(planoId, aberto.get("plano").get("versao").asLong());
        assertThat(semUids(api.get("/aluno/painel", aluno, 200).get("treino").get("conteudo").get("sessoes")))
                .isEqualTo(semUids(conteudo.get("sessoes")));
    }

    @Test
    void serieComAAlavancaAntigaApareceNoHistoricoNosRecordesENoPacote() throws Exception {
        Plano p = gravarAntigo(true, c -> {
        });
        UUID antes = registrar(p, ws, hoje.minusDays(10), "80", COM_ALAVANCA);
        UUID depois = registrar(p, ws, hoje.minusDays(3), "90", COM_ALAVANCA);
        UUID semAlavanca = registrar(p, backOff, hoje.minusDays(3), "50", SEM_ALAVANCA);
        String comPosicao = "maquina-ficticia|pos-5";

        for (JsonNode dias : List.of(api.get("/alunos/" + alunoId + "/execucoes", treinador, 200),
                api.get("/aluno/execucoes", aluno, 200))) {
            assertThat(dias.findParents("serieUid")).hasSize(3);
            for (UUID id : List.of(antes, depois)) {
                JsonNode serie = serieFeita(dias, id);
                assertThat(serie.get("montagem").get("perfil").get("id").asString()).isEqualTo("pos-5");
                assertThat(serie.get("montagem").get("perfil").get("rotulo").asString()).isEqualTo("5");
                assertThat(serie.get("perfilId").asString()).isEqualTo(comPosicao);
            }
            assertThat(serieFeita(dias, semAlavanca).get("perfilId").asString()).isEqualTo("maquina-ficticia");
        }

        for (JsonNode progresso : List.of(
                api.get("/alunos/" + alunoId + "/progresso?exercicioId=" + biblioteca, treinador, 200),
                api.get("/aluno/progresso?exercicioId=" + biblioteca, aluno, 200))) {
            // O back-off não entra: o papel dele é pós-trabalho e o progresso só conta a série de trabalho.
            assertThat(progresso.valueStream()
                    .map(x -> x.get("perfilId").asString() + " " + x.get("perfil").asString() + " "
                            + x.get("maiorCargaTrabalho").decimalValue().intValue()))
                    .containsExactly(comPosicao + " Remada fictícia · Perfil 5 80", comPosicao + " Remada fictícia · Perfil 5 90");
        }

        JsonNode painel = api.get("/aluno/painel", aluno, 200);
        JsonNode recordes = painel.get("recordes").get("exercicios");
        assertThat(recordes.get(biblioteca + "|" + comPosicao).get("maiorCarga").decimalValue()).isEqualByComparingTo("90");
        assertThat(recordes.get(biblioteca + "|maquina-ficticia").get("maiorCarga").decimalValue()).isEqualByComparingTo("50");

        JsonNode anteriores = painel.get("anteriores").get("exercicios").get(biblioteca.toString());
        assertThat(anteriores.get("data").asString()).isEqualTo(hoje.minusDays(3).toString());
        assertThat(anteriores.get("series")).hasSize(2);
        assertThat(anteriores.get("series").get(0).get("montagem").get("perfil").get("rotulo").asString()).isEqualTo("5");

        assertThat(painel.get("ultimasCargas").get(biblioteca.toString()).get("perfilId").asString()).isEqualTo(comPosicao);

        JsonNode daSemana = api.get("/alunos/" + alunoId + "/recordes/semana", treinador, 200);
        assertThat(daSemana.get("total").asInt()).isEqualTo(1);
        assertThat(daSemana.get("series").get(0).get("data").asString()).isEqualTo(hoje.minusDays(3).toString());
    }

    @Test
    void editarEPublicarUmTreinoAntigoMantemAVersaoAnteriorEOHistorico() throws Exception {
        Plano p = gravarAntigo(true, c -> {
        });
        UUID feita = registrar(p, ws, hoje.minusDays(3), "80", COM_ALAVANCA);

        JsonNode aberto = api.get("/planos-treino/" + p.id(), treinador, 200);
        ObjectNode editado = (ObjectNode) aberto.get("rascunho");
        ((ObjectNode) exercicioDe(editado).get("series").get(0)).put("repsMax", 9);
        exercicioDe(editado).putObject("perfilDeResistencia").put("recado", "Recado fictício");
        JsonNode salvo = api.put("/planos-treino/" + p.id() + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano antigo editado", editado, aberto.get("plano").get("versao").asLong()), 200);
        publicar(p.id(), salvo.get("plano").get("versao").asLong());

        JsonNode treino = api.get("/aluno/painel?perfilDeResistencia=true", aluno, 200).get("treino");
        assertThat(treino.get("numero").asInt()).isEqualTo(2);
        JsonNode novo = treino.get("conteudo").get("sessoes").get(0).get("exercicios").get(0);
        assertThat(novo.get("series").get(0).get("repsMax").asInt()).isEqualTo(9);
        assertThat(novo.get("series").get(0).get("uid").asString()).isEqualTo(ws.toString());
        assertThat(novo.get("perfilDeResistencia").get("recado").asString()).isEqualTo("Recado fictício");

        assertThat(json.readTree(colunaDaVersao(p, 1))).isEqualTo(p.conteudo());
        JsonNode serie = serieFeita(api.get("/aluno/execucoes", aluno, 200), feita);
        assertThat(serie.get("montagem").get("perfil").get("rotulo").asString()).isEqualTo("5");
        assertThat(serie.get("carga").decimalValue()).isEqualByComparingTo("80");
    }

    /** O primeiro formato desta branch prescrevia a alavanca dentro do perfil; a chave saiu do código. */
    @Test
    void perfilComAChaveAlavancaQueSaiuAbreEPublicaSemEla() throws Exception {
        Plano p = gravarAntigo(true, c -> {
            ObjectNode perfil = exercicioDe(c).putObject("perfilDeResistencia");
            perfil.putArray("divisao").addObject().put("nome", "Em cima").put("percentual", 100);
            perfil.put("alavanca", "3").put("recado", "Recado fictício");
            ((ObjectNode) exercicioDe(c).get("series").get(0)).putObject("perfilDeResistencia").put("alavanca", "4");
        });
        assertThat(colunaDaVersao(p, 1)).contains("alavanca");

        JsonNode aberto = api.get("/planos-treino/" + p.id(), treinador, 200);
        JsonNode doTreinador = aberto.get("rascunho");
        JsonNode daVersao = api.get("/planos-treino/" + p.id() + "/versoes/1", treinador, 200).get("conteudo");
        JsonNode doAluno = api.get("/aluno/painel?perfilDeResistencia=true", aluno, 200).get("treino").get("conteudo");
        for (JsonNode conteudo : List.of(doTreinador, daVersao, doAluno)) {
            JsonNode ex = conteudo.get("sessoes").get(0).get("exercicios").get(0);
            assertThat(conteudo.toString()).doesNotContain("alavanca");
            assertThat(ex.get("perfilDeResistencia").get("recado").asString()).isEqualTo("Recado fictício");
            assertThat(ex.get("perfilDeResistencia").get("divisao").get(0).get("percentual").asInt()).isEqualTo(100);
            // Só tinha a alavanca: sobra o objeto vazio.
            assertThat(ex.get("series").get(0).get("perfilDeResistencia").isEmpty()).isTrue();
        }
        assertThat(api.get("/aluno/painel", aluno, 200).toString()).doesNotContain("perfilDeResistencia");

        publicar(p.id(), aberto.get("plano").get("versao").asLong());
        assertThat(colunaDaVersao(p, 2)).contains("Recado fictício").doesNotContain("alavanca");
    }

    private ObjectNode antigo(JsonNode metodologia) {
        ObjectNode c = (ObjectNode) json.readTree(TREINO_ANTIGO.replace("$SESSAO", sessao.toString())
                .replace("$EXERCICIO", exercicio.toString()).replace("$BIBLIOTECA", biblioteca.toString())
                .replace("$WS", ws.toString()).replace("$BACKOFF", backOff.toString())
                .replace("$DESCANSO", UUID.randomUUID().toString()));
        // A cópia da metodologia que todo plano leva (o formato dela não mudou).
        c.set("metodologia", metodologia);
        return c;
    }

    private JsonNode criarPlano() throws Exception {
        return api.post("/alunos/" + alunoId + "/planos-treino", treinador, Map.of("titulo", "Plano antigo fictício"), 200);
    }

    /** Cria o plano pela API e troca o conteúdo por JDBC; publicado, ganha a versão 1 liberada, como a publicação deixava. */
    private Plano gravarAntigo(boolean publicado, Consumer<ObjectNode> ajuste) throws Exception {
        JsonNode criado = criarPlano();
        UUID id = UUID.fromString(criado.get("plano").get("id").asString());
        ObjectNode conteudo = antigo(criado.get("rascunho").get("metodologia"));
        ajuste.accept(conteudo);
        jdbc.update("update plano_treino set rascunho = cast(? as jsonb) where id = ?", conteudo.toString(), id);
        UUID versao = UUID.randomUUID();
        if (publicado) {
            jdbc.update("update plano_treino set ativo = true, versao_publicada = 1, versao_liberada = 1, publicado_em = now() "
                    + "where id = ?", id);
            jdbc.update("insert into plano_treino_versao (id, consultoria_id, plano_id, numero, titulo, conteudo, publicado_em, "
                            + "publicado_por) select ?, consultoria_id, id, 1, titulo, cast(? as jsonb), now(), ? from plano_treino "
                            + "where id = ?", versao, conteudo.toString(),
                    UUID.fromString(treinador.get("usuario").get("id").asString()), id);
        }
        return new Plano(id.toString(), versao.toString(), conteudo);
    }

    private String colunaDaVersao(Plano p, int numero) {
        return jdbc.queryForObject("select conteudo::text from plano_treino_versao where plano_id = cast(? as uuid) and numero = ?",
                String.class, p.id(), numero);
    }

    private void publicar(String planoId, long versao) throws Exception {
        api.post("/planos-treino/" + planoId + "/publicar", treinador, Map.of("versao", versao, "confirmarAvisos", true), 200);
    }

    /** Registra a série pela sincronização e grava a montagem antiga direto na coluna. */
    private UUID registrar(Plano p, UUID serieUid, LocalDate data, String carga, String montagem) throws Exception {
        UUID id = UUID.randomUUID();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", p.versaoId());
        r.put("sessaoUid", sessao.toString());
        r.put("exercicioUid", exercicio.toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", data.toString());
        r.put("carga", carga);
        r.put("repeticoes", 8);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        JsonNode resposta = api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(r)), 200);
        assertThat(resposta.get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        assertThat(jdbc.update("update execucao_serie set montagem = cast(? as jsonb) where id = ?", montagem, id)).isEqualTo(1);
        return id;
    }

    private static ObjectNode exercicioDe(JsonNode conteudo) {
        return (ObjectNode) conteudo.get("sessoes").get(0).get("exercicios").get(0);
    }

    private static JsonNode serieFeita(JsonNode dias, UUID id) {
        return dias.findParents("serieUid").stream().filter(s -> s.get("id").asString().equals(id.toString()))
                .findFirst().orElseThrow();
    }

    private static JsonNode semUids(JsonNode no) {
        JsonNode copia = no.deepCopy();
        copia.findParents("uid").forEach(x -> ((ObjectNode) x).remove("uid"));
        return copia;
    }
}
