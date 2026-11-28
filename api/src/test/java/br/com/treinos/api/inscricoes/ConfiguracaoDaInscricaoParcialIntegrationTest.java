package br.com.treinos.api.inscricoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code PUT /inscricoes/configuracao}: o texto de apresentação ausente mantém o gravado; {@code null} explícito ou em branco
 * apaga (é como o app limpa). JSON cru, sem a chave. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ConfiguracaoDaInscricaoParcialIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private JsonNode salvar(Consumer<ObjectNode> extra) throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        ObjectNode corpo = json.createObjectNode().put("aberta", true);
        if (atual.path("versao").isNull()) corpo.putNull("versao"); else corpo.put("versao", atual.path("versao").asLong());
        extra.accept(corpo);
        return api.put("/inscricoes/configuracao", admin, corpo, 200);
    }

    @Test
    void textoAusenteMantemNuloOuEmBrancoApaga() throws Exception {
        assertThat(salvar(c -> c.put("texto", "Texto fictício da página.")).path("texto").asString())
                .isEqualTo("Texto fictício da página.");

        assertThat(salvar(c -> { }).path("texto").asString()).isEqualTo("Texto fictício da página.");
        assertThat(api.get("/inscricoes/configuracao", admin, 200).path("texto").asString()).isEqualTo("Texto fictício da página.");

        assertThat(salvar(c -> c.putNull("texto")).path("texto").isNull()).isTrue();

        salvar(c -> c.put("texto", "Outro texto fictício."));
        assertThat(salvar(c -> c.put("texto", "   ")).path("texto").isNull()).isTrue();
    }

    @Test
    void textoAcimaDoLimiteContinuaRecusado() throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        ObjectNode corpo = json.createObjectNode().put("aberta", true).put("texto", "a".repeat(2001));
        if (atual.path("versao").isNull()) corpo.putNull("versao"); else corpo.put("versao", atual.path("versao").asLong());
        api.put("/inscricoes/configuracao", admin, corpo, 400);
    }
}
