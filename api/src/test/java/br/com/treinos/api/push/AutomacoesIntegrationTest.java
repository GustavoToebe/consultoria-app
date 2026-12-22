package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.automacoes.RotinaDeAutomacoes;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Automações (V230) com o Expo de mentira: nada sai sem regra ligada, uma vez por ocorrência (também com duas rodadas ao mesmo
 * tempo), revisão pelo treinador, pausa, silêncio, resposta privada, isolamento e LGPD. Cada teste afirma só sobre os alunos que
 * criou (a rotina varre todas as consultorias do banco compartilhado). Nomes fictícios.
 */
@AutoConfigureMockMvc
class AutomacoesIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeAutomacoes rotina;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    private record Aluno(UUID id, JsonNode login) { }

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        EXPO.modo(ExpoFalso.Modo.OK);
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private LocalDateTime as(int hora) {
        return hoje.atTime(hora, 0);
    }

    private Aluno aluno(JsonNode treinador, String nome) throws Exception {
        UUID id = api.criarAluno(treinador, nome);
        return new Aluno(id, api.convidarEEntrar(treinador, id));
    }

    /** Um aluno que treinou há {@code dias} dias. */
    private Aluno parado(JsonNode treinador, String nome, int dias) throws Exception {
        Aluno a = aluno(treinador, nome);
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, a.id(), treino.conteudo());
        String versao = api.get("/aluno/painel", a.login(), 200).path("treino").path("versaoId").asString();
        api.marcarSerie(a.login(), versao, treino, hoje.minusDays(dias));
        return a;
    }

    private Map<String, Object> corpo(String evento, String modo, String texto) {
        Map<String, Object> c = new HashMap<>(Map.of("nome", "Regra fictícia", "evento", evento, "hora", 9, "modo", modo,
                "publico", "TODOS", "texto", texto));
        if (evento.equals("SEM_TREINO")) {
            c.put("dias", 7);
        }
        return c;
    }

    private String regra(JsonNode treinador, Map<String, Object> corpo) throws Exception {
        return api.post("/automacoes/regras", treinador, corpo, 200).path("id").asString();
    }

    private String ligada(String evento, String modo, String texto) throws Exception {
        String id = regra(admin, corpo(evento, modo, texto));
        api.post("/automacoes/regras/" + id + "/ativar", admin, null, 200);
        return id;
    }

    private List<JsonNode> mensagens(Aluno a) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/aluno/mensagens", a.login(), 200).forEach(lista::add);
        return lista;
    }

    private int noSino(Aluno a) {
        return jdbc.queryForObject("select count(*) from notificacao where tipo = 'MENSAGEM' and usuario_id = "
                + "(select usuario_id from aluno where id = ?)", Integer.class, a.id());
    }

    @Test
    void regraDesligadaNaoEnviaEAtivadaEnviaUmaVezSoDentroDoHorario() throws Exception {
        Aluno ana = parado(admin, "Ana Fictícia Auto", 30);
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/aluno/push-token", ana.login(), Map.of("token", token, "plataforma", "ANDROID"), 204);
        String id = regra(admin, corpo("SEM_TREINO", "AUTOMATICO", "Oi, {primeiro_nome}! Faz {dias} dias."));

        rotina.rodar(as(10));
        assertThat(mensagens(ana)).isEmpty();

        api.post("/automacoes/regras/" + id + "/ativar", admin, null, 200);
        rotina.rodar(as(8)); // antes da hora da regra
        rotina.rodar(as(21)); // silêncio
        assertThat(mensagens(ana)).isEmpty();

        // Duas rodadas ao mesmo tempo: um aviso só.
        try (var fios = Executors.newFixedThreadPool(2)) {
            var um = fios.submit(() -> rotina.rodar(as(10)));
            var outro = fios.submit(() -> rotina.rodar(as(10)));
            um.get();
            outro.get();
        }
        rotina.rodar(as(11));
        rotina.rodar(as(10).plusDays(1));

        assertThat(mensagens(ana)).singleElement().satisfies(m -> {
            assertThat(m.path("texto").asString()).isEqualTo("Oi, Ana! Faz 30 dias.");
            assertThat(m.path("lida").asBoolean()).isFalse();
        });
        assertThat(noSino(ana)).isEqualTo(1);
        // O push é genérico: nada do texto nem do nome.
        String enviados = EXPO.chamadas().stream().map(c -> c.corpo()).filter(c -> c.contains(token)).reduce("", String::concat);
        assertThat(enviados).contains("Nova mensagem", "Abra o app para ler.").doesNotContain("Ana", "30 dias");

        // Excluir a regra que já enviou é recusado.
        api.delete("/automacoes/regras/" + id, admin, 409);
    }

    @Test
    void revisarEhPrivadoAteOTreinadorEnviarEARespostaEhIdempotente() throws Exception {
        Aluno bia = parado(admin, "Bia Fictícia Auto", 20);
        ligada("SEM_TREINO", "REVISAR", "Oi, {primeiro_nome}.");
        rotina.rodar(as(10));
        rotina.rodar(as(10));

        JsonNode fila = api.get("/automacoes/revisar", admin, 200);
        assertThat(fila.path("total").asInt()).isEqualTo(1);
        String entrega = fila.path("itens").get(0).path("id").asString();
        assertThat(mensagens(bia)).as("o aluno não vê o aviso privado").isEmpty();
        api.post("/aluno/mensagens/" + entrega + "/lida", bia.login(), null, 404);

        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Sentimos sua falta."), 200);
        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "De novo."), 409);
        assertThat(mensagens(bia)).singleElement().satisfies(m -> assertThat(m.path("texto").asString()).isEqualTo("Sentimos sua falta."));

        Map<String, Object> resposta = Map.of("id", UUID.randomUUID().toString(), "texto", "Volto amanhã.");
        api.post("/aluno/mensagens/" + entrega + "/respostas", bia.login(), resposta, 200);
        JsonNode depois = api.post("/aluno/mensagens/" + entrega + "/respostas", bia.login(), resposta, 200);
        assertThat(depois.path("respostas").size()).isEqualTo(1);
        JsonNode comResposta = api.get("/automacoes/revisar", admin, 200).path("itens").get(0);
        assertThat(comResposta.path("aguardaEquipe").asBoolean()).isTrue();
        assertThat(comResposta.path("respostas").get(0).path("texto").asString()).isEqualTo("Volto amanhã.");

        api.post("/automacoes/entregas/" + entrega + "/respostas", admin,
                Map.of("id", UUID.randomUUID().toString(), "texto", "Combinado."), 200);
        assertThat(api.get("/automacoes/revisar", admin, 200).path("total").asInt()).isZero();
        assertThat(mensagens(bia).getFirst().path("lida").asBoolean()).isFalse();

        // Exportação leva a conversa; anonimizar apaga.
        JsonNode exportado = api.get("/alunos/" + bia.id() + "/exportacao", admin, 200).path("mensagensDasAutomacoes").path("itens");
        assertThat(exportado.size()).isEqualTo(1);
        assertThat(exportado.get(0).path("respostas").size()).isEqualTo(2);
        api.patch("/alunos/" + bia.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + bia.id() + "/anonimizar", admin, Map.of("nomeConfirmado", "Bia Fictícia Auto"), 200);
        assertThat(jdbc.queryForObject("select count(*) from automacao_entrega where aluno_id = ?", Integer.class, bia.id())).isZero();
    }

    @Test
    void voltarATreinarOuPausarTiraOAvisoDaFila() throws Exception {
        Aluno caio = parado(admin, "Caio Fictício Auto", 20);
        String id = ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();

        api.post("/automacoes/regras/" + id + "/pausar", admin, null, 200);
        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Oi."), 409);
        assertThat(api.get("/automacoes/revisar", admin, 200).path("total").asInt()).isZero();
        assertThat(mensagens(caio)).isEmpty();
    }

    @Test
    void boasVindasPulaQuemJaEntrouETreinoConcluidoEAniversarioSaemUmaVez() throws Exception {
        Aluno antigo = aluno(admin, "Duda Antiga Auto");
        ligada("BOAS_VINDAS", "AUTOMATICO", "Boas-vindas à {consultoria}, {primeiro_nome}!");
        Aluno novo = aluno(admin, "Eli Nova Auto");
        rotina.rodar(as(10));
        rotina.rodar(as(12));
        assertThat(mensagens(antigo)).isEmpty();
        assertThat(mensagens(novo)).hasSize(1);

        ligada("ANIVERSARIO", "AUTOMATICO", "Parabéns, {primeiro_nome}!");
        jdbc.update("update aluno set data_nascimento = ? where id = ?", Date.valueOf(hoje.minusYears(28)), antigo.id());
        ligada("TREINO_CONCLUIDO", "AUTOMATICO", "Mandou bem!");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(admin, antigo.id(), treino.conteudo());
        String versao = api.get("/aluno/painel", antigo.login(), 200).path("treino").path("versaoId").asString();
        // Uma concluída hoje e uma antiga (como a de um histórico importado): só a de hoje elogia.
        for (LocalDate dia : List.of(hoje, hoje.minusDays(10))) {
            jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, "
                    + "resultado, alterado_no_aparelho_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, 'COMPLETA', now() "
                    + "from aluno where id = ?", UUID.randomUUID(), versao, treino.sessaoUid(), Date.valueOf(dia), antigo.id());
        }
        rotina.rodar(as(10));
        rotina.rodar(as(10));
        assertThat(mensagens(antigo)).extracting(m -> m.path("texto").asString())
                .containsExactlyInAnyOrder("Parabéns, Duda!", "Mandou bem!");
    }

    @Test
    void outraConsultoriaEOutroAlunoNaoVeemEVariavelDesconhecidaEhRecusada() throws Exception {
        Aluno fabio = parado(admin, "Fábio Fictício Auto", 20);
        Aluno gil = aluno(admin, "Gil Fictício Auto");
        api.post("/automacoes/regras", admin, corpo("SEM_TREINO", "REVISAR", "Oi, {sobrenome}."), 422);
        api.post("/automacoes/regras", admin, corpo("ANIVERSARIO", "REVISAR", "Há {dias} dias."), 422);
        String id = ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();

        JsonNode outra = api.novoTreinador();
        api.post("/automacoes/entregas/" + entrega + "/enviar", outra, Map.of("texto", "Oi."), 404);
        api.post("/automacoes/regras/" + id + "/pausar", outra, null, 404);
        assertThat(api.get("/automacoes/revisar", outra, 200).path("total").asInt()).isZero();
        assertThat(api.get("/automacoes/regras", outra, 200).size()).isZero();

        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Oi."), 200);
        api.post("/aluno/mensagens/" + entrega + "/respostas", gil.login(),
                Map.of("id", UUID.randomUUID().toString(), "texto", "Intruso."), 404);
        assertThat(mensagens(fabio)).hasSize(1);
        api.get("/automacoes/revisar", fabio.login(), 403);
    }
}
