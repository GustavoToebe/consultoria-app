package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Sem a chave do assistente ligada, toda rota /agente responde 503 de mensagem fixa e o GET /eu diz que ele está desligado. */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.agente.habilitado=false")
class AgenteDesligadoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    @Test
    void desligadoResponde503DeMensagemFixaEOEuTrazFalso() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        for (String rota : new String[] {"/agente/creditos", "/agente/configuracao", "/agente/preferencias"}) {
            JsonNode erro = api.get(rota, admin, 503);
            assertThat(erro.path("codigo").asString()).isEqualTo("AGENTE_INDISPONIVEL");
            assertThat(erro.path("mensagem").asString()).isEqualTo("O assistente não está disponível no momento.");
        }
        api.post("/agente/conversas", admin, Map.of(), 503);
        assertThat(api.get("/eu", admin, 200).path("agenteHabilitado").asBoolean()).isFalse();
    }
}
