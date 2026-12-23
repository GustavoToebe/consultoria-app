package br.com.treinos.api.dominioemail;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Como nasce em produção: chave desligada e sem segredo. Nem um domínio já verificado é usado no envio. */
@AutoConfigureMockMvc
@TestPropertySource(properties = {"treinos.email-dominio.habilitado=false", "treinos.email-dominio.resend-api-key="})
class DominioDeEmailDesligadoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RemetenteProprio remetente;

    @Test
    void rotasDao503OAppSabeEOEnvioUsaODaPlataforma() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        String rota = "/consultoria/dominio-de-email";

        assertThat(api.get("/eu", admin, 200).path("emailDominioProprioHabilitado").asBoolean()).isFalse();
        for (JsonNode erro : new JsonNode[] {api.get(rota, admin, 503),
                api.put(rota, admin, Map.of("dominio", "suamarca.com.br", "endereco", "contato"), 503),
                api.post(rota + "/verificar", admin, Map.of(), 503), api.delete(rota, admin, 503)}) {
            assertThat(erro.path("codigo").asString()).isEqualTo("DOMINIO_DE_EMAIL_INDISPONIVEL");
        }

        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
        jdbc.update("insert into consultoria_dominio_email (id, consultoria_id, dominio, endereco, resend_id, situacao, registros) "
                + "values (gen_random_uuid(), ?, ?, 'contato', 'qualquer', 'VERIFICADO', '[]')",
                consultoria, "desligado-" + consultoria + ".com.br");
        assertThat(remetente.enderecoDe(consultoria)).isNull();
    }
}
