package br.com.treinos.api.googleagenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** A API como na produção antes de existir qualquer variável do Google: sobe, e nada do Google Agenda responde. */
@AutoConfigureMockMvc
class GoogleAgendaDesligadoIntegrationTest extends AbstractIntegrationTest {

    @DynamicPropertySource
    static void semNenhumaVariavel(DynamicPropertyRegistry registry) {
        registry.add("treinos.google-agenda.habilitado", () -> "false");
        registry.add("treinos.google-agenda.client-id", () -> "");
        registry.add("treinos.google-agenda.client-secret", () -> "");
        registry.add("treinos.google-agenda.chaves", () -> "");
        registry.add("treinos.google-agenda.chave-ativa", () -> "");
        registry.add("treinos.google-agenda.envio-agendado", () -> "true");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private GoogleAgendaSincronizacao job;

    @Test
    void desligadoNaoRespondeNemApareceNoEu() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();

        assertThat(api.get("/eu", admin, 200).path("googleAgendaHabilitado").asBoolean(true)).isFalse();
        for (JsonNode resposta : new JsonNode[]{
                api.get("/agenda/google", admin, 503),
                api.post("/agenda/google/autorizacao", admin, Map.of(), 503),
                api.post("/agenda/google/conexao", admin, Map.of("codigo", "x", "estado", "y"), 503),
                api.delete("/agenda/google/conexao", admin, 503)}) {
            assertThat(resposta.path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_INDISPONIVEL");
        }
        job.rodar();
    }

    @Test
    void ligadoExigeOsSegredosEEnderecosComHttps() {
        assertThatThrownBy(() -> new GoogleAgendaProperties(true, " ", "s", "c", "a", null, null, null, null, null, null))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("TREINOS_GOOGLE_AGENDA_CLIENT_ID");
        assertThatThrownBy(() -> new GoogleAgendaProperties(true, "i", "s", "c", "a", null, "http://exemplo.test/token",
                null, null, null, null)).isInstanceOf(IllegalStateException.class).hasMessageContaining("https");
    }
}
