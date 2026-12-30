package br.com.treinos.api.academia;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Academia do aluno na conta dele (V609): versão e conflito, reenvio sem duplicar, cada aluno só vê a sua, sai na exportação
 * e some na anonimização. Dados fictícios.
 */
@AutoConfigureMockMvc
class AcademiaIntegrationTest extends AbstractIntegrationTest {

    private static final String EXERCICIO = "11111111-1111-1111-1111-111111111111";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Academia");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    @Test
    void guardaComVersaoEReenvioNaoDuplicaEVersaoAntigaViraConflito() throws Exception {
        JsonNode vazia = api.get("/aluno/academia", aluno, 200);
        assertThat(vazia.get("versao").asInt()).isZero();
        assertThat(vazia.get("equipamentos").size()).isZero();

        JsonNode primeiro = enviar(aluno, envio(0, 20), 200);
        assertThat(primeiro.get("situacao").asString()).isEqualTo("ACEITO");
        assertThat(primeiro.get("academia").get("versao").asInt()).isEqualTo(1);
        assertThat(enviar(aluno, envio(0, 20), 200).get("academia").get("versao").asInt()).isEqualTo(1);

        assertThat(enviar(aluno, envio(1, 15), 200).get("academia").get("versao").asInt()).isEqualTo(2);
        JsonNode atrasado = enviar(aluno, envio(1, 25), 200);
        assertThat(atrasado.get("situacao").asString()).isEqualTo("CONFLITO");
        assertThat(atrasado.get("academia").get("academia").get("anilhasKg").get(0).asDouble()).isEqualTo(15.0);
        JsonNode guardada = api.get("/aluno/academia", aluno, 200);
        assertThat(guardada.get("versao").asInt()).isEqualTo(2);
        assertThat(guardada.get("equipamentos").get(EXERCICIO).asString()).isEqualTo("PILHA");
    }

    @Test
    void recusaPesoForaDoLimite() throws Exception {
        enviar(aluno, envio(0, 1001), 422);
        enviar(aluno, envio(0, 0), 422);
        assertThat(jdbc.queryForObject("select count(*) from academia_do_aluno where aluno_id = ?", Integer.class, alunoId)).isZero();
    }

    @Test
    void cadaAlunoEConsultoriaSoVeemASuaEATreinadoraNaoUsaARota() throws Exception {
        enviar(aluno, envio(0, 20), 200);
        JsonNode outro = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Outro Aluno Fictício"));
        assertThat(api.get("/aluno/academia", outro, 200).get("versao").asInt()).isZero();
        JsonNode outroTreinador = api.novoTreinador();
        JsonNode deLa = api.convidarEEntrar(outroTreinador, api.criarAluno(outroTreinador, "Aluno Fictício de Outra Consultoria"));
        assertThat(api.get("/aluno/academia", deLa, 200).get("versao").asInt()).isZero();
        assertThat(enviar(deLa, envio(0, 5), 200).get("academia").get("versao").asInt()).isEqualTo(1);
        assertThat(api.get("/aluno/academia", aluno, 200).get("academia").get("anilhasKg").get(0).asDouble()).isEqualTo(20.0);
        api.get("/aluno/academia", treinador, 403);
        api.get("/alunos/" + alunoId + "/exportacao", outroTreinador, 404);
    }

    @Test
    void saiNaExportacaoESomeNaAnonimizacao() throws Exception {
        enviar(aluno, envio(0, 20), 200);
        JsonNode exportada = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).get("academia").get("itens");
        assertThat(exportada.get(0).get("academia").get("anilhasKg").get(0).asDouble()).isEqualTo(20.0);
        assertThat(exportada.get(0).get("equipamentos").get(EXERCICIO).asString()).isEqualTo("PILHA");
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício Academia"), 200);
        assertThat(jdbc.queryForObject("select count(*) from academia_do_aluno where aluno_id = ?", Integer.class, alunoId)).isZero();
    }

    private static Map<String, Object> envio(int versaoBase, int anilha) {
        Map<String, Object> envio = new LinkedHashMap<>();
        envio.put("versaoBase", versaoBase);
        envio.put("academia", Map.of("anilhasKg", List.of(anilha), "pilha", Map.of("auxiliaresKg", List.of(2.5)), "halteresKg", List.of()));
        envio.put("equipamentos", Map.of(EXERCICIO, "PILHA"));
        return envio;
    }

    private JsonNode enviar(JsonNode login, Map<String, Object> envio, int status) throws Exception {
        return api.post("/aluno/academia", login, envio, status);
    }
}
