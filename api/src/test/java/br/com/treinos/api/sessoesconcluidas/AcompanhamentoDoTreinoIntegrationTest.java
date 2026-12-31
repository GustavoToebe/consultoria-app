package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import br.com.treinos.api.treino.ConteudoTreino;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O cartão "Treinos concluídos" da ficha e o "Ver treino" (22/12): os campos só do treinador, o "Marcar todos" que deixa os de
 * dor e a comparação com o plano. Só dados fictícios.
 */
@AutoConfigureMockMvc
class AcompanhamentoDoTreinoIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private String versaoId;
    private String base;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Acompanhamento");
        treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        base = "/alunos/" + alunoId + "/sessoes-concluidas";
    }

    @Test
    void aLinhaDoTreinadorTrazDorSeriesMiniaturaEQuemViuSemVazarParaOAluno() throws Exception {
        serie(treino.wsUid(), hoje, "40", 10);
        UUID id = concluir(hoje, "Senti dor na lombar.");
        UUID video = midia(id, "VIDEO", 0);
        api.put(base + "/" + id + "/visto", treinador, Map.of(), 200);

        JsonNode l = api.get(base, treinador, 200).get("sessoes").get(0);
        assertThat(l.get("comentarioComDor").asBoolean()).isTrue();
        assertThat(l.get("notaComDor").asBoolean()).isFalse();
        assertThat(l.get("seriesFeitas").asInt()).isEqualTo(1);
        assertThat(l.get("seriesPrevistas").asInt()).isEqualTo(2); // o feeder do treino de teste não conta
        assertThat(l.get("capa").get("id").asString()).isEqualTo(video.toString());
        assertThat(l.get("capa").get("tipo").asString()).isEqualTo("VIDEO");
        assertThat(l.get("vistoPorNome").asString()).isNotBlank();

        // Com foto, ela é a miniatura, mesmo depois do vídeo na ordem.
        UUID foto = midia(id, "FOTO", 1);
        assertThat(api.get(base, treinador, 200).get("sessoes").get(0).get("capa").get("id").asString()).isEqualTo(foto.toString());

        // A apagada não é miniatura nem entra na contagem.
        jdbc.update("update sessao_midia set apagada_em = now() where id = ?", foto);
        assertThat(api.get(base, treinador, 200).get("sessoes").get(0).get("capa").get("id").asString()).isEqualTo(video.toString());
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("midias").asInt()).isEqualTo(1);

        // Sem ALUNO_SENSIVEL_LER: nem dor nem miniatura; as séries e quem viu continuam.
        JsonNode restrito = api.get(base, membro(Set.of("ALUNO_LER", "REGISTRO_LER")), 200).get("sessoes").get(0);
        assertThat(restrito.has("comentarioComDor")).isFalse();
        assertThat(restrito.has("notaComDor")).isFalse();
        assertThat(restrito.has("capa")).isFalse();
        assertThat(restrito.get("seriesFeitas").asInt()).isEqualTo(1);
        assertThat(restrito.has("vistoPorNome")).isTrue();

        JsonNode doAluno = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0);
        assertThat(doAluno.has("vistoPorNome")).isFalse();
        assertThat(doAluno.has("comentarioComDor")).isFalse();
        assertThat(doAluno.has("capa")).isFalse();
    }

    @Test
    void marcarTodosDeixaOsDeDorEOsJaVistos() throws Exception {
        UUID comDor = concluir(hoje, "A lombar travou.");
        UUID comNota = concluir(hoje.minusDays(1), null);
        nota(hoje.minusDays(1), "dor na lombar");
        UUID limpo = concluir(hoje.minusDays(2), "O banco estava ocupado, substitui pela máquina.");
        UUID jaVisto = concluir(hoje.minusDays(3), null);
        String vistoAntes = api.put(base + "/" + jaVisto + "/visto", treinador, Map.of(), 200).get("vistoEm").asString();

        assertThat(api.get("/alunos/" + alunoId + "/notas-de-exercicio", treinador, 200).get("notas").get(0).get("dor").asBoolean()).isTrue();
        assertThat(api.get("/alunos/" + alunoId + "/notas-de-exercicio", membro(Set.of("ALUNO_LER", "REGISTRO_LER")), 200)
                .get("notas").get(0).get("dor").isNull()).isTrue();

        JsonNode r = api.post(base + "/vistos", treinador, Map.of("ids", List.of(comDor, comNota, limpo, jaVisto)), 200);
        assertThat(r.get("marcadas").valueStream().map(JsonNode::asString)).containsExactly(limpo.toString());
        assertThat(r.get("mantidasPorDor").valueStream().map(JsonNode::asString))
                .containsExactly(comDor.toString(), comNota.toString());
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida_visto where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(2);
        assertThat(api.put(base + "/" + jaVisto + "/visto", treinador, Map.of(), 200).get("vistoEm").asString()).isEqualTo(vistoAntes);
    }

    @Test
    void marcarTodosExigeAsDuasPermissoesERecusaIdAlheioSemMarcarNada() throws Exception {
        UUID id = concluir(hoje, null);
        Map<String, Object> pedido = Map.of("ids", List.of(id));
        api.post(base + "/vistos", membro(Set.of("ALUNO_LER", "REGISTRO_LER", "REGISTRO_REAGIR")), pedido, 403);
        api.post(base + "/vistos", membro(Set.of("ALUNO_LER", "REGISTRO_LER", "ALUNO_SENSIVEL_LER")), pedido, 403);
        api.post(base + "/vistos", aluno, pedido, 403);
        api.post(base + "/vistos", api.novoTreinador(), pedido, 404);
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício Acompanhamento");
        api.post("/alunos/" + outroAluno + "/sessoes-concluidas/vistos", treinador, pedido, 404);
        api.post(base + "/vistos", treinador, Map.of("ids", List.of(id, UUID.randomUUID())), 404);
        api.post(base + "/vistos", treinador, Map.of("ids", List.of()), 400);
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida_visto where aluno_id = ?", Integer.class, alunoId))
                .isZero();
    }

    @Test
    void comparacaoTrazOPlanoACargaDeAntesEORecorde() throws Exception {
        serie(treino.wsUid(), hoje.minusDays(7), "32.5", 12);
        serie(treino.wsUid(), hoje, "35", 12);
        UUID id = concluir(hoje, null);

        JsonNode c = api.get(base + "/" + id + "/comparacao", treinador, 200);
        assertThat(c.get("plano")).hasSize(1);
        assertThat(c.get("plano").get(0).get("exercicioUid").asString()).isEqualTo(treino.exercicioUid().toString());
        assertThat(c.get("plano").get(0).get("nome").asString()).isEqualTo("Remada baixa na polia");
        assertThat(c.get("plano").get(0).get("pedeRegistro").asBoolean()).isTrue();
        JsonNode antes = c.get("anteriores").get(treino.exercicioUid().toString());
        assertThat(antes.get("carga").asDouble()).isEqualTo(32.5);
        assertThat(antes.get("data").asString()).isEqualTo(hoje.minusDays(7).toString());
        assertThat(c.get("recordes").valueStream().map(JsonNode::asString)).containsExactly(treino.exercicioUid().toString());

        api.get(base + "/" + id + "/comparacao", membro(Set.of("ALUNO_LER", "REGISTRO_LER")), 200);
        api.get(base + "/" + id + "/comparacao", membro(Set.of("ALUNO_LER")), 403);
        api.get(base + "/" + id + "/comparacao", api.novoTreinador(), 404);
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício Comparação");
        api.get("/alunos/" + outroAluno + "/sessoes-concluidas/" + id + "/comparacao", treinador, 404);
    }

    /** Hotfix de 28/12: depois de renovar o plano, o "antes" do exercício livre ainda é achado pelo nome. */
    @Test
    void comparacaoTrazACargaDeAntesDoExercicioLivreDeOutroPlano() throws Exception {
        registrarLivre(publicarLivre(), hoje.minusDays(5), "40");
        JsonNode novo = publicarLivre();
        registrarLivre(novo, hoje, "45");
        UUID id = UUID.randomUUID();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", novo.get("versaoId").asString());
        r.put("sessaoUid", novo.get("conteudo").get("sessoes").get(0).get("uid").asString());
        r.put("data", hoje.toString());
        r.put("concluida", true);
        r.put("resultado", "PARCIAL");
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", List.of(r)), 200);

        String uid = novo.get("conteudo").get("sessoes").get(0).get("exercicios").get(0).get("uid").asString();
        JsonNode antes = api.get(base + "/" + id + "/comparacao", treinador, 200).get("anteriores").get(uid);
        assertThat(antes.get("carga").asDouble()).isEqualTo(40);
    }

    /** Publica um treino de um exercício livre (uids novos) e devolve o treino como o aluno o vê. */
    private JsonNode publicarLivre() throws Exception {
        var exercicio = new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, "Remada livre fictícia", "LIVRE", null, null,
                true, "kg", List.of(ConteudoTreino.Serie.de(UUID.randomUUID(), "WORKING", 6, 8,
                        ConteudoTreino.Carga.de(ConteudoTreino.CARGA_TRABALHO))));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino("Objetivo fictício", null, List.of(
                new ConteudoTreino.Sessao(UUID.randomUUID(), "Segunda - Costas", 1, "TREINO", null, null, null, List.of(exercicio)),
                new ConteudoTreino.Sessao(UUID.randomUUID(), "Domingo - Off", 7, "DESCANSO", null, null, null, List.of()))));
        return api.get("/aluno/painel", aluno, 200).get("treino");
    }

    private void registrarLivre(JsonNode treinoDoAluno, LocalDate data, String carga) throws Exception {
        JsonNode sessao = treinoDoAluno.get("conteudo").get("sessoes").get(0);
        JsonNode exercicio = sessao.get("exercicios").get(0);
        Map<String, Object> r = registroDoExercicio(data);
        r.put("planoVersaoId", treinoDoAluno.get("versaoId").asString());
        r.put("sessaoUid", sessao.get("uid").asString());
        r.put("exercicioUid", exercicio.get("uid").asString());
        r.put("serieUid", exercicio.get("series").get(0).get("uid").asString());
        r.put("carga", carga);
        r.put("repeticoes", 8);
        r.put("concluida", true);
        JsonNode resposta = api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(r)), 200);
        assertThat(resposta.get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
    }

    private UUID concluir(LocalDate data, String comentario) throws Exception {
        UUID id = UUID.randomUUID();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("data", data.toString());
        r.put("concluida", true);
        r.put("resultado", "PARCIAL");
        r.put("comentario", comentario);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        if (jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ? and data = ?", Integer.class, alunoId, data) == 0) {
            api.marcarSerie(aluno, versaoId, treino, data);
        }
        JsonNode resposta = api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", List.of(r)), 200);
        assertThat(resposta.get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        return id;
    }

    private void serie(UUID serieUid, LocalDate data, String carga, int reps) throws Exception {
        Map<String, Object> r = registroDoExercicio(data);
        r.put("serieUid", serieUid.toString());
        r.put("carga", carga);
        r.put("repeticoes", reps);
        r.put("concluida", true);
        JsonNode resposta = api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(r)), 200);
        assertThat(resposta.get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
    }

    private void nota(LocalDate data, String texto) throws Exception {
        Map<String, Object> r = registroDoExercicio(data);
        r.put("exercicioId", treino.exercicioId().toString());
        r.put("texto", texto);
        JsonNode resposta = api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(r)), 200);
        assertThat(resposta.get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
    }

    private Map<String, Object> registroDoExercicio(LocalDate data) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("data", data.toString());
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    /** A linha da mídia direto no banco: o envio real precisa do bucket e não é o que este teste confere. */
    private UUID midia(UUID sessaoId, String tipo, int ordem) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, content_type, duracao_segundos, situacao, objeto_chave)
                select ?, consultoria_id, aluno_id, id, ?, ?, 1000, 'application/octet-stream', ?, 'OK', ? from sessao_concluida where id = ?""",
                id, tipo, ordem, "VIDEO".equals(tipo) ? 10 : null, "teste/" + id, sessaoId);
        return id;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
