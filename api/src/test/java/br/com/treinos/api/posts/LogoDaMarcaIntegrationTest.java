package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** "Criar a minha logo": a cor de cada consultoria, os arquivos e o envio pela rota da logo. Dados fictícios. */
@AutoConfigureMockMvc
class LogoDaMarcaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private void cor(JsonNode login, String cor) {
        jdbc.update("update consultoria set cor_primaria = ? where id = (select consultoria_id from usuario where id = ?::uuid)",
                cor, login.path("usuario").path("id").asString());
    }

    private byte[] arquivo(JsonNode login, Map<String, String> pedido) throws Exception {
        return mvc.perform(post("/posts/logos/arquivo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(pedido)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
    }

    @Test
    void cincoOpcoesNaCorDaPropriaConsultoria() throws Exception {
        cor(admin, "#0F766E");
        JsonNode outro = api.novoTreinador();
        cor(outro, "#7C3AED");

        JsonNode minhas = api.post("/posts/logos/previas", admin, Map.of("nome", "João & Cia"), 200);
        assertThat(minhas).hasSize(5);
        assertThat(minhas.get(1).path("modelo").asString()).isEqualTo("IMPACTO");
        assertThat(minhas.get(1).at("/arte/elementos/0/tipo").asString()).isEqualTo("forma");
        assertThat(minhas.get(1).at("/arte/elementos/0/cor").asString()).isEqualTo("#0F766E");
        assertThat(api.post("/posts/logos/previas", outro, Map.of("nome", "João & Cia"), 200).get(1).at("/arte/elementos/0/cor").asString())
                .isEqualTo("#7C3AED");

        assertThat(api.post("/posts/logos/previas", admin, Map.of("nome", "Força 🔥"), 422).path("codigo").asString())
                .isEqualTo("LOGO_NOME_INVALIDO");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }

    @Test
    void oZipTrazOsQuatroEOPngEntraPelaRotaDaLogo() throws Exception {
        List<String> nomes = new ArrayList<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(arquivo(admin, Map.of("nome", "Aurora", "modelo", "NEON"))))) {
            for (var e = zip.getNextEntry(); e != null; e = zip.getNextEntry()) {
                nomes.add(e.getName());
            }
        }
        assertThat(nomes).containsExactly("logo-clara.png", "logo-escura.png", "logo-fundo-transparente.png", "logo-quadrada.png");

        for (var envio : Map.of("PARA_O_APP", "false", "PARA_O_APP_ESCURA", "true").entrySet()) {
            byte[] png = arquivo(admin, Map.of("nome", "Aurora", "modelo", "NEON", "variante", envio.getKey()));
            mvc.perform(multipart(HttpMethod.PUT, "/consultoria/marca/logo?escura=" + envio.getValue())
                            .file(new MockMultipartFile("arquivo", "logo.png", "image/png", png))
                            .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                    .andExpect(status().isOk());
        }
        JsonNode marca = api.get("/consultoria", admin, 200).path("marca");
        assertThat(marca.path("logoUrl").asString()).isNotBlank();
        assertThat(marca.path("logoEscuraUrl").asString()).isNotBlank();
    }
}
