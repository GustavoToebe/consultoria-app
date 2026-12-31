package br.com.treinos.api.security;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** O cabeçalho {@code X-Dono-Do-Envio} só serve para recusar o envio de outra conta. Dados fictícios. */
@AutoConfigureMockMvc
class DonoDoEnvioIntegrationTest extends AbstractIntegrationTest {

    private static final String CABECALHO = "X-Dono-Do-Envio";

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
    private JsonNode outro;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Um");
        aluno = api.convidarEEntrar(treinador, alunoId);
        outro = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Fictício Dois"));
    }

    @Test
    void doMesmoUsuarioOuSemCabecalhoGrava() throws Exception {
        assertThat(enviar(aluno, id(aluno)).getResponse().getStatus()).isEqualTo(200);
        assertThat(enviar(outro, null).getResponse().getStatus()).isEqualTo(200);
        assertThat(gravados()).isEqualTo(2);
    }

    @Test
    void deOutraContaRecusaSemGravar() throws Exception {
        for (JsonNode login : List.of(outro, treinador)) {
            MvcResult r = enviar(login, id(aluno));
            assertThat(r.getResponse().getStatus()).isEqualTo(409);
            assertThat(r.getResponse().getContentAsString()).contains("\"ENVIO_DE_OUTRA_CONTA\"");
        }
        assertThat(gravados()).isZero();
    }

    @Test
    void oCabecalhoPassaNoCorsDoApp() throws Exception {
        MvcResult r = mvc.perform(options("/aluno/agua").header("Origin", "http://localhost:8081")
                .header("Access-Control-Request-Method", "POST").header("Access-Control-Request-Headers", CABECALHO)).andReturn();
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Headers")).contains(CABECALHO);
    }

    private static String id(JsonNode login) {
        return login.get("usuario").get("id").asString();
    }

    private MvcResult enviar(JsonNode login, String dono) throws Exception {
        var registro = Map.of("id", UUID.randomUUID().toString(), "data", LocalDate.now(Fuso.BRASILIA).toString(),
                "aguaMl", 500, "alteradoNoAparelhoEm", Instant.now().toString());
        var pedido = post("/aluno/agua").header("Authorization", ApiDeTeste.bearer(login))
                .contentType(MediaType.APPLICATION_JSON).content(api.paraJson(Map.of("registros", List.of(registro))));
        if (dono != null) {
            pedido.header(CABECALHO, dono);
        }
        return mvc.perform(pedido).andReturn();
    }

    private int gravados() {
        return jdbc.queryForObject("select count(*) from agua_do_dia where aluno_id in (select id from aluno where nome like 'Aluno Fictício %' and consultoria_id = "
                + "(select consultoria_id from aluno where id = ?))", Integer.class, alunoId);
    }
}
