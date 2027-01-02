package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Com o assistente desligado o editor funciona inteiro; só a escrita com IA responde 503. */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.agente.habilitado=false")
class PostsSemAgenteIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private TemasDoDia temas;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void temasDeHojeNaoChamamOProvedor() {
        ProvedorDoAgenteDeTeste.limpar();
        // O banco é das classes todas: tema guardado por outra apareceria aqui.
        jdbc.update("delete from tema_do_dia");
        temas.rodar();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(temas.ultimos().temas()).isEmpty();
    }

    @Test
    void editorFuncionaSemIa() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        String id = api.post("/posts", admin, Map.of("titulo", "Sem IA", "documento", Map.of("formato", "QUADRADO", "fonte", "PADRAO",
                "cores", Map.of("fundo", "#111318", "texto", "#FFFFFF", "destaque", "#C8102E"), "comMarca", true,
                "paginas", List.of(Map.of("titulo", "Capa", "texto", "", "textoAlternativo", "", "fundo", "LISO", "foco", "CENTRO",
                        "posicao", "MEIO")))), 200).get("id").asString();
        api.get("/posts/" + id, admin, 200);
        api.get("/posts/geracao/consumo", admin, 503);
        api.post("/posts/ajuste", admin, Map.of("chave", java.util.UUID.randomUUID(), "texto", "Texto fictício", "paginas", List.of()), 503);
    }
}
