package br.com.treinos.api.consultoria;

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
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "via Overtraining" (V122, D8): padrão ligado, o PUT da marca só muda quando o campo vem, e o aluno recebe o valor na marca do
 * pacote offline (painel) e no login. Só dados fictícios.
 */
@AutoConfigureMockMvc
class MarcaViaOvertrainingIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private JsonNode gravar(Map<String, Object> extra) throws Exception {
        JsonNode atual = api.get("/consultoria", treinador, 200);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", atual.get("marca").get("nome").asString());
        corpo.put("corPrimaria", atual.get("marca").get("corPrimaria").asString());
        corpo.put("fonteTitulo", "PADRAO");
        corpo.put("temaPadrao", "CLARO");
        corpo.put("versao", atual.get("versao").asLong());
        corpo.putAll(extra);
        return api.put("/consultoria/marca", treinador, corpo, 200);
    }

    @Test
    void nasceLigadoCampoAusenteNaoMudaEOPacoteDoAlunoTrazOValor() throws Exception {
        JsonNode inicial = api.get("/consultoria", treinador, 200);
        assertThat(inicial.get("mostrarViaOvertraining").asBoolean()).isTrue();
        assertThat(inicial.get("marca").get("mostrarViaOvertraining").asBoolean()).isTrue();

        // Sem o campo (como o app antigo ou um PUT que só troca a cor) o valor gravado não muda.
        assertThat(gravar(Map.of()).get("mostrarViaOvertraining").asBoolean()).isTrue();

        JsonNode desligada = gravar(Map.of("mostrarViaOvertraining", false));
        assertThat(desligada.get("mostrarViaOvertraining").asBoolean()).isFalse();
        assertThat(desligada.get("marca").get("mostrarViaOvertraining").asBoolean()).isFalse();
        // Campo ausente depois de desligar também mantém desligado (não "derruba" para o padrão).
        assertThat(gravar(Map.of()).get("mostrarViaOvertraining").asBoolean()).isFalse();
        // Nulo explícito = ausente.
        Map<String, Object> nulo = new LinkedHashMap<>();
        nulo.put("mostrarViaOvertraining", null);
        assertThat(gravar(nulo).get("mostrarViaOvertraining").asBoolean()).isFalse();
        assertThat(api.get("/consultoria", treinador, 200).get("mostrarViaOvertraining").asBoolean()).isFalse();

        // O aluno recebe o valor na marca do pacote (painel) e no login/eu.
        UUID alunoId = api.criarAluno(treinador, "Aluno Fictício");
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        assertThat(api.get("/aluno/painel", aluno, 200).get("marca").get("mostrarViaOvertraining").asBoolean()).isFalse();
        assertThat(api.get("/eu", aluno, 200).get("marca").get("mostrarViaOvertraining").asBoolean()).isFalse();

        gravar(Map.of("mostrarViaOvertraining", true));
        assertThat(api.get("/aluno/painel", aluno, 200).get("marca").get("mostrarViaOvertraining").asBoolean()).isTrue();
        assertThat(jdbc.queryForObject("select mostrar_via_overtraining from consultoria where id = ?::uuid", Boolean.class,
                inicial.get("marca").get("id").asString())).isTrue();
    }

    @Test
    void consultoriaNovaNasceLigadaNoBancoEAOutraNaoMuda() throws Exception {
        JsonNode outro = api.novoTreinador();
        gravar(Map.of("mostrarViaOvertraining", false));
        assertThat(api.get("/consultoria", outro, 200).get("mostrarViaOvertraining").asBoolean()).isTrue();
    }
}
