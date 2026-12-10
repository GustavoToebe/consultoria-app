package br.com.treinos.api.contratos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Texto bruto do modelo acima de {@link ContratoModeloService#TEXTO_BRUTO_MAXIMO} é recusado antes de normalizar e sanitizar, com
 * 422 e sem repetir o texto. O texto usado cabia nos 100.000 caracteres depois do sanitizador (antes da trava era aceito).
 */
@AutoConfigureMockMvc
class ContratoModeloTextoBrutoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    @Test
    void textoBrutoGrandeDemaisERecusadoAntesDeSanitizar() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        String texto = "<p>" + "<x>".repeat(70_000) + "</p>";

        JsonNode erro = api.post("/contratos/modelos", admin,
                Map.of("nome", "Modelo grande " + UUID.randomUUID(), "texto", texto), 422);

        assertThat(erro.path("codigo").asString()).isEqualTo("CONTRATO_MODELO_INVALIDO");
        assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("texto");
        assertThat(erro.path("fieldErrors").get(0).path("message").asString())
                .isEqualTo("O texto pode ter até 100.000 caracteres.");
        assertThat(erro.toString()).doesNotContain("<x><x>");
    }
}
