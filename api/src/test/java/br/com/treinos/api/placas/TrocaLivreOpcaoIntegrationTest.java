package br.com.treinos.api.placas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
 * Troca livre do aluno (V131, {@code docs/planos/placas-no-aluno.md}, D9, D12): a opção no PUT parcial da marca (ausente e nulo
 * mantêm), em {@code GET /consultoria} e no {@code GET /eu} do aluno; a busca ({@code GET /aluno/exercicios/busca}) só com a
 * opção ligada, só ativos, compatíveis e da própria consultoria; e o nome da troca livre nas rotas do treinador. Só dados fictícios.
 */
@AutoConfigureMockMvc
class TrocaLivreOpcaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private String marca;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        marca = "Zq" + UUID.randomUUID().toString().substring(0, 6);
        alunoId = api.criarAluno(treinador, "Aluno Troca Livre Fictício");
        treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    private JsonNode salvar(JsonNode quem, Consumer<ObjectNode> extra) throws Exception {
        long versao = api.get("/consultoria", quem, 200).get("versao").asLong();
        ObjectNode corpo = json.createObjectNode().put("nome", "SARAIVA TEAM").put("corPrimaria", "#C62828")
                .put("fonteTitulo", "PADRAO").put("temaPadrao", "CLARO").put("versao", versao);
        extra.accept(corpo);
        return api.put("/consultoria/marca", quem, corpo, 200);
    }

    private UUID exercicio(String nome, String modalidade) throws Exception {
        return UUID.fromString(api.post("/exercicios", treinador, Map.of("nome", nome, "modalidade", modalidade), 200).get("id").asString());
    }

    private List<String> busca(String q) throws Exception {
        return api.get("/aluno/exercicios/busca?q=" + q + "&paraExercicioId=" + treino.exercicioId(), aluno, 200)
                .valueStream().map(e -> e.get("id").asString()).toList();
    }

    @Test
    void putParcialLigaDesligaAusenteENuloMantemEOEuDoAlunoReflete() throws Exception {
        assertThat(api.get("/consultoria", treinador, 200).get("alunoTrocaLivre").asBoolean()).as("padrão ligada").isTrue();
        assertThat(api.get("/eu", aluno, 200).get("alunoTrocaLivre").asBoolean()).isTrue();
        assertThat(api.get("/eu", treinador, 200).has("alunoTrocaLivre")).as("o treinador lê em GET /consultoria").isFalse();

        assertThat(salvar(treinador, c -> c.put("alunoTrocaLivre", false)).get("alunoTrocaLivre").asBoolean()).isFalse();
        assertThat(salvar(treinador, c -> { }).get("alunoTrocaLivre").asBoolean()).as("ausente mantém").isFalse();
        assertThat(salvar(treinador, c -> c.putNull("alunoTrocaLivre")).get("alunoTrocaLivre").asBoolean()).as("nulo mantém").isFalse();
        assertThat(api.get("/eu", aluno, 200).get("alunoTrocaLivre").asBoolean()).isFalse();

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/consultoria", outro, 200).get("alunoTrocaLivre").asBoolean()).as("a outra consultoria não muda").isTrue();

        assertThat(salvar(treinador, c -> c.put("alunoTrocaLivre", true)).get("alunoTrocaLivre").asBoolean()).isTrue();
        assertThat(api.get("/eu", aluno, 200).get("alunoTrocaLivre").asBoolean()).isTrue();
        // Só a mudança audita (desligar e religar); ausente e nulo não.
        assertThat(banco.queryForObject("select count(*) from auditoria a join usuario u on u.consultoria_id = a.consultoria_id "
                + "where u.email = ? and a.acao = 'TROCA_LIVRE_DO_ALUNO_ALTERADA'", Integer.class,
                treinador.get("usuario").get("email").asString())).isEqualTo(2);
    }

    @Test
    void buscaFiltraPorTrechoSemAcentoAtivosCompativeisSemOProprioENuncaDeOutraConsultoria() throws Exception {
        UUID supino = exercicio("Supino " + marca + "máquina", "MAQUINA");
        UUID remada = exercicio("Remada " + marca + " curvada", "LIVRE");
        UUID esteira = exercicio("Esteira " + marca, "CARDIO");
        UUID arquivado = exercicio("Crucifixo " + marca, "MAQUINA");
        api.delete("/exercicios/" + arquivado, treinador, 204);
        JsonNode outro = api.novoTreinador();
        api.post("/exercicios", outro, Map.of("nome", "Supino " + marca + " do outro", "modalidade", "MAQUINA"), 200);

        assertThat(busca(marca)).containsExactly(remada.toString(), supino.toString());
        // Sem acento e sem caixa: "maquina" acha "máquina".
        assertThat(busca(marca.toLowerCase(java.util.Locale.ROOT) + "MAQUINA")).containsExactly(supino.toString());
        List<String> todos = busca("");
        assertThat(todos).doesNotContain(esteira.toString(), arquivado.toString(), treino.exercicioId().toString()).hasSizeLessThanOrEqualTo(30);

        JsonNode item = api.get("/aluno/exercicios/busca?q=" + marca + "maquina&paraExercicioId=" + treino.exercicioId(), aluno, 200).get(0);
        assertThat(item.get("nome").asString()).isEqualTo("Supino " + marca + "máquina");
        assertThat(item.get("modalidade").asString()).isEqualTo("MAQUINA");
        assertThat(item.has("grupoMuscular")).isTrue();

        // Cardio só por cardio.
        List<String> paraCardio = api.get("/aluno/exercicios/busca?q=" + marca + "&paraExercicioId=" + esteira, aluno, 200)
                .valueStream().map(e -> e.get("id").asString()).toList();
        assertThat(paraCardio).isEmpty();
    }

    @Test
    void desligadaE403AntesDe404EParaExercicioDeOutraConsultoriaE404() throws Exception {
        JsonNode outro = api.novoTreinador();
        UUID doOutro = UUID.fromString(api.post("/exercicios", outro, Map.of("nome", "Exercício do outro fictício",
                "modalidade", "MAQUINA"), 200).get("id").asString());
        api.get("/aluno/exercicios/busca?paraExercicioId=" + doOutro, aluno, 404);
        api.get("/aluno/exercicios/busca?paraExercicioId=" + UUID.randomUUID(), aluno, 404);
        api.get("/aluno/exercicios/busca?paraExercicioId=" + treino.exercicioId(), treinador, 403);

        salvar(treinador, c -> c.put("alunoTrocaLivre", false));
        JsonNode erro = api.get("/aluno/exercicios/busca?paraExercicioId=" + doOutro, aluno, 403);
        assertThat(erro.get("codigo").asString()).isEqualTo("TROCA_LIVRE_DESLIGADA");
        erro = api.get("/aluno/exercicios/busca?q=a&paraExercicioId=" + treino.exercicioId(), aluno, 403);
        assertThat(erro.get("codigo").asString()).isEqualTo("TROCA_LIVRE_DESLIGADA");
    }

    @Test
    void trocaLivreAparecePeloNomeDaBibliotecaNasRotasDoTreinador() throws Exception {
        String nome = "Agachamento livre fictício " + marca;
        UUID livre = exercicio(nome, "LIVRE");
        String versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        UUID id = UUID.randomUUID();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("serieUid", treino.wsUid().toString());
        r.put("data", LocalDate.now(Fuso.BRASILIA).toString());
        r.put("carga", "40");
        r.put("repeticoes", 8);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        r.put("exercicioId", livre.toString());
        assertThat(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(r)), 200).get("resultados").get(0)
                .get("situacao").asString()).isEqualTo("ACEITO");

        JsonNode troca = api.get("/alunos/" + alunoId + "/trocas-de-exercicio", treinador, 200).get("trocas").get(0);
        assertThat(troca.get("alternativa").get("exercicioId").asString()).isEqualTo(livre.toString());
        assertThat(troca.get("alternativa").get("nome").asString()).isEqualTo(nome);
        assertThat(troca.get("principal").get("nome").asString()).isEqualTo("Remada baixa na polia");

        JsonNode pendente = api.get("/trocas-de-exercicio/pendentes", treinador, 200).get("trocas").valueStream()
                .filter(p -> p.get("alunoId").asString().equals(alunoId.toString())).findFirst().orElseThrow();
        assertThat(pendente.get("troca").get("alternativa").get("nome").asString()).isEqualTo(nome);
    }
}
