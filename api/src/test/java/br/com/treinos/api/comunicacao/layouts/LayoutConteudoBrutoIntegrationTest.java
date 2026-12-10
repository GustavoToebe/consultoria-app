package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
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
 * Texto bruto acima de {@link LayoutEnvioService#CONTEUDO_BRUTO_MAXIMO} é recusado antes de sanitizar, ao salvar (e-mail e
 * impressão) e na pré-visualização, com 422 e sem repetir o conteúdo. Os textos usados aqui passavam do sanitizador antes da trava
 * (o de marcação inútil virava "Escreva o conteúdo"), então o 422 com a mensagem de tamanho prova a recusa prévia.
 */
@AutoConfigureMockMvc
class LayoutConteudoBrutoIntegrationTest extends AbstractIntegrationTest {

    private static final String MENSAGEM = "O conteúdo pode ter até 50.000 caracteres.";
    // 120 mil caracteres que o sanitizador reduziria a nada: sem a trava, o erro seria outro.
    private static final String MARCACAO_INUTIL = "<x>".repeat(40_000);

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void emailEImpressaoRecusamOTextoBrutoGrandeDemais() throws Exception {
        for (String tipoEnvio : new String[] {"EMAIL", "IMPRESSAO"}) {
            JsonNode erro = api.post("/layouts", admin, Map.of(
                    "nome", "Grande " + UUID.randomUUID(),
                    "tipoLayout", "ANIVERSARIO",
                    "tipoEnvio", tipoEnvio,
                    "conteudo", MARCACAO_INUTIL,
                    "ativo", true,
                    "padrao", false), 422);
            confereRecusa(erro);
        }
    }

    @Test
    void preVisualizacaoRecusaOTextoBrutoGrandeDemais() throws Exception {
        for (String tipoEnvio : new String[] {"WHATSAPP", "EMAIL", "IMPRESSAO", "WHATSAPP_OFICIAL"}) {
            JsonNode erro = api.post("/layouts/pre-visualizar", admin, Map.of(
                    "tipoLayout", "ANIVERSARIO",
                    "tipoEnvio", tipoEnvio,
                    "conteudo", MARCACAO_INUTIL), 422);
            confereRecusa(erro);
        }
    }

    private static void confereRecusa(JsonNode erro) {
        assertThat(erro.path("codigo").asString()).isEqualTo("LAYOUT_INVALIDO");
        assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("conteudo");
        assertThat(erro.path("fieldErrors").get(0).path("message").asString()).isEqualTo(MENSAGEM);
        assertThat(erro.toString()).doesNotContain("<x><x>");
    }
}
