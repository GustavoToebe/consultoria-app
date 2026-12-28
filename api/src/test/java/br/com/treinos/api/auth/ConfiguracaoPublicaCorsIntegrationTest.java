package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * A landing ({@code www}) lê {@code GET /publico/configuracao} para saber se o cadastro está aberto: CORS só dessa origem, só GET e
 * sem credencial. As outras origens não ganham nada, as do app seguem como antes e o www não ganha outras rotas.
 */
@AutoConfigureMockMvc
class ConfiguracaoPublicaCorsIntegrationTest extends AbstractIntegrationTest {

    private static final String WWW = "https://www.overtraining.app";
    private static final String CAMINHO = "/publico/configuracao";

    @Autowired private MockMvc mvc;

    @Test
    void wwwLeAConfiguracaoComCorsSemCredencial() throws Exception {
        MvcResult r = mvc.perform(get(CAMINHO).header("Origin", WWW)).andExpect(status().isOk()).andReturn();
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo(WWW);
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Credentials")).isNull();
        // A resposta tem cache público de 5 min: sem o Vary, um cache entregaria o cabeçalho de uma origem à outra.
        assertThat(r.getResponse().getHeaders("Vary")).anySatisfy(v -> assertThat(v).contains("Origin"));
        assertThat(r.getResponse().getContentAsString()).contains("\"cadastroAberto\"")
                // Sem TREINOS_DESKTOP_VERSAO_MINIMA o campo do Desktop nem aparece.
                .doesNotContain("desktopVersaoMinima");
    }

    @Test
    void outraOrigemNaoGanhaOCabecalhoEOAppSegueComoAntes() throws Exception {
        MvcResult alheio = mvc.perform(get(CAMINHO).header("Origin", "https://site-alheio.example")).andReturn();
        assertThat(alheio.getResponse().getHeader("Access-Control-Allow-Origin")).isNull();

        MvcResult app = mvc.perform(get(CAMINHO).header("Origin", "http://localhost:8081")).andExpect(status().isOk()).andReturn();
        assertThat(app.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo("http://localhost:8081");
        assertThat(app.getResponse().getHeader("Access-Control-Allow-Credentials")).isEqualTo("true");
    }

    @Test
    void wwwNaoGanhaOutrosMetodosNemOutrasRotas() throws Exception {
        mvc.perform(options(CAMINHO).header("Origin", WWW).header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
        mvc.perform(options("/publico/termos").header("Origin", WWW).header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
        MvcResult termos = mvc.perform(get("/publico/termos").header("Origin", WWW)).andReturn();
        assertThat(termos.getResponse().getHeader("Access-Control-Allow-Origin")).isNull();
    }
}
