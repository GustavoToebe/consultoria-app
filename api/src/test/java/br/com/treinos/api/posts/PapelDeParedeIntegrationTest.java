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

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** "Papel de parede": estilo, cor, nome e logo só da própria consultoria, sem IA e sem crédito. Dados fictícios. */
@AutoConfigureMockMvc
class PapelDeParedeIntegrationTest extends AbstractIntegrationTest {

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

    private void enviarLogo(JsonNode login) throws Exception {
        BufferedImage imagem = new BufferedImage(200, 100, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = imagem.createGraphics();
        g.setColor(Color.RED);
        g.fillRect(0, 0, 200, 100);
        g.dispose();
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(imagem, "png", png);
        mvc.perform(multipart(HttpMethod.PUT, "/consultoria/marca/logo")
                        .file(new MockMultipartFile("arquivo", "logo.png", "image/png", png.toByteArray()))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().isOk());
    }

    private static JsonNode previa(JsonNode lista, String modelo, String formato) {
        for (JsonNode p : lista) {
            if (p.path("modelo").asString().equals(modelo) && p.path("formato").asString().equals(formato)) {
                return p;
            }
        }
        throw new AssertionError("sem a prévia " + modelo + " " + formato);
    }

    private BufferedImage baixar(JsonNode login, String modelo, String formato) throws Exception {
        byte[] png = mvc.perform(post("/posts/papeis-de-parede/arquivo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("modelo", modelo, "formato", formato))))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/png"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        return ImageIO.read(new ByteArrayInputStream(png));
    }

    @Test
    void cadaConsultoriaRecebeASuaCorEASuaLogo() throws Exception {
        cor(admin, "#0F766E");
        JsonNode outro = api.novoTreinador();
        cor(outro, "#7C3AED");
        enviarLogo(admin);

        JsonNode minhas = api.get("/posts/papeis-de-parede", admin, 200);
        assertThat(minhas).hasSize(10);
        assertThat(previa(minhas, "MINIMALISTA", "COMPUTADOR").at("/arte/elementos/0/cor").asString()).isEqualTo("#0F766E");
        assertThat(previa(minhas, "MINIMALISTA", "COMPUTADOR").at("/arte/elementos/1/tipo").asString()).isEqualTo("logo");
        assertThat(previa(minhas, "NEON", "CELULAR").at("/arte/elementos/1/tipo").asString()).isEqualTo("traco");
        assertThat(previa(minhas, "NEON", "CELULAR").at("/arte/altura").asInt()).isEqualTo(3120);
        JsonNode dele = api.get("/posts/papeis-de-parede", outro, 200);
        assertThat(previa(dele, "MINIMALISTA", "COMPUTADOR").at("/arte/elementos/0/cor").asString()).isEqualTo("#7C3AED");
        assertThat(previa(dele, "MINIMALISTA", "COMPUTADOR").at("/arte/elementos")).hasSize(1);

        // A logo de 200x100 é vermelha e fica acima da linha; a outra consultoria não a recebe.
        BufferedImage meu = baixar(admin, "MINIMALISTA", "COMPUTADOR");
        assertThat(meu.getWidth()).isEqualTo(2560);
        assertThat(meu.getRGB(1280, 720 - 200)).isEqualTo(Color.RED.getRGB());
        BufferedImage semLogo = baixar(outro, "MINIMALISTA", "COMPUTADOR");
        assertThat(semLogo.getRGB(1280, 720 - 200)).isEqualTo(Color.decode("#111318").getRGB());

        assertThat(api.post("/posts/papeis-de-parede/arquivo", admin, Map.of("modelo", "NEON"), 422).path("codigo").asString())
                .isEqualTo("PAPEL_INVALIDO");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }
}
