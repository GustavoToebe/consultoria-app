package br.com.treinos.api.cep;

import br.com.treinos.api.AbstractIntegrationTest;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * CEP do cadastro público de treinador ({@code POST /publico/cadastro-treinador/cep}): sem login, só rua, bairro, cidade e UF na
 * resposta, CEP inválido ou inexistente com o erro amigável de sempre (nunca 500) e limite por IP (baixo só aqui, com IPs
 * próprios). Serviço de CEP de mentira no loopback, sem rede. O fechado está no {@code CadastroFechadoIntegrationTest}.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.limites.cep-ip=3")
class CepDoCadastroIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/publico/cadastro-treinador/cep";
    private static final HttpServer SERVICO = servico();

    @DynamicPropertySource
    static void servicoDeCep(DynamicPropertyRegistry registry) {
        String url = "http://127.0.0.1:" + SERVICO.getAddress().getPort() + "/ws/{cep}/json/";
        registry.add("treinos.cep.url-principal", () -> url);
        registry.add("treinos.cep.url-reserva", () -> url);
    }

    /** ViaCEP de mentira: um CEP que existe (com campos a mais, que não podem vazar) e qualquer outro inexistente. */
    private static HttpServer servico() {
        try {
            HttpServer servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            servidor.createContext("/", troca -> {
                String corpo = troca.getRequestURI().getPath().contains("85807677")
                        ? "{\"cep\":\"85807-677\",\"logradouro\":\"Rua Fictícia\",\"bairro\":\"Centro\",\"localidade\":\"Cascavel\","
                        + "\"uf\":\"PR\",\"ibge\":\"4104808\",\"ddd\":\"45\"}"
                        : "{\"erro\":true}";
                byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
                troca.getResponseHeaders().add("Content-Type", "application/json");
                troca.sendResponseHeaders(200, bytes.length);
                troca.getResponseBody().write(bytes);
                troca.close();
            });
            servidor.start();
            return servidor;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    @Test
    void semLoginDevolveSoOEnderecoDoCep() throws Exception {
        MvcResult r = consultar("85807-677", "198.51.100.61");
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        JsonNode endereco = json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(endereco.propertyNames()).containsExactlyInAnyOrder("logradouro", "bairro", "cidade", "uf");
        assertThat(endereco.path("cidade").asString()).isEqualTo("Cascavel");
        assertThat(endereco.path("uf").asString()).isEqualTo("PR");
    }

    @Test
    void cepInvalidoOuInexistenteDaOErroAmigavel() throws Exception {
        MvcResult invalido = consultar("123", "198.51.100.62");
        assertThat(invalido.getResponse().getStatus()).isEqualTo(400);
        assertThat(codigo(invalido)).isEqualTo("CEP_INVALIDO");
        MvcResult inexistente = consultar("85800-999", "198.51.100.62");
        assertThat(inexistente.getResponse().getStatus()).isEqualTo(404);
        assertThat(codigo(inexistente)).isEqualTo("CEP_NAO_ENCONTRADO");
        assertThat(inexistente.getResponse().getContentAsString(StandardCharsets.UTF_8)).doesNotContain("85800");
    }

    @Test
    void limitePorIpDa429ComRetryAfterSemTravarOutroIp() throws Exception {
        String ip = "198.51.100.63";
        for (int i = 0; i < 3; i++) {
            assertThat(consultar("123", ip).getResponse().getStatus()).isEqualTo(400);
        }
        MvcResult limitada = consultar("85807-677", ip);
        assertThat(limitada.getResponse().getStatus()).isEqualTo(429);
        assertThat(limitada.getResponse().getHeader("Retry-After")).isNotBlank();
        assertThat(consultar("85807-677", "198.51.100.64").getResponse().getStatus()).isEqualTo(200);
    }

    private MvcResult consultar(String cep, String ip) throws Exception {
        return mvc.perform(post(ROTA).with(req -> {
            req.setRemoteAddr(ip);
            return req;
        }).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("cep", cep)))).andReturn();
    }

    private String codigo(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).path("codigo").asString();
    }
}
