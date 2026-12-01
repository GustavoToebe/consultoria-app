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
 * apaga (é como o app limpa); o {@code responsavelId} ausente mantém, {@code null} tira e UUID troca (nesta rota e na do link do
 * questionário). JSON cru, sem a chave. Só dados fictícios.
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
    @Test
    void mostrarPrecoDosPlanosAusenteMantemEFalseExplicitoDesliga() throws Exception {
        assertThat(salvar(c -> c.put("mostrarPrecoDosPlanos", true)).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        assertThat(salvar(c -> { }).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        assertThat(api.get("/inscricoes/configuracao", admin, 200).path("mostrarPrecoDosPlanos").asBoolean()).isTrue();
        assertThat(salvar(c -> c.put("mostrarPrecoDosPlanos", false)).path("mostrarPrecoDosPlanos").asBoolean()).isFalse();
    }

    /** Corpo cru de {@code PUT}: {@code aberta} e a versão lida; {@code extra} põe (ou não) o {@code responsavelId}. */
    private JsonNode salvarResponsavel(String caminho, Consumer<ObjectNode> extra) throws Exception {
        JsonNode atual = api.get(caminho, admin, 200);
        ObjectNode corpo = json.createObjectNode().put("aberta", true);
        if (atual.path("versao").isNull()) corpo.putNull("versao"); else corpo.put("versao", atual.path("versao").asLong());
        extra.accept(corpo);
        return api.put(caminho, admin, corpo, 200);
    }

    /** Ausente mantém o responsável, {@code null} explícito tira e um UUID troca; nos dois caminhos que gravam o link. */
    private void responsavelAusenteMantemNuloLimpaEUuidAltera(String caminho) throws Exception {
        String eu = admin.get("usuario").get("id").asString();

        assertThat(salvarResponsavel(caminho, c -> c.put("responsavelId", eu)).path("responsavelId").asString()).isEqualTo(eu);

        assertThat(salvarResponsavel(caminho, c -> { }).path("responsavelId").asString()).isEqualTo(eu);
        assertThat(api.get(caminho, admin, 200).path("responsavelId").asString()).isEqualTo(eu);

        assertThat(salvarResponsavel(caminho, c -> c.putNull("responsavelId")).path("responsavelId").isNull()).isTrue();
        assertThat(api.get(caminho, admin, 200).path("responsavelId").isNull()).isTrue();

        // Sem responsável, ausente continua sem; texto que não é UUID é 400 e nada muda.
        assertThat(salvarResponsavel(caminho, c -> { }).path("responsavelId").isNull()).isTrue();
        JsonNode atual = api.get(caminho, admin, 200);
        api.put(caminho, admin, json.createObjectNode().put("aberta", true).put("versao", atual.path("versao").asLong())
                .put("responsavelId", "nao-e-uuid"), 400);
        assertThat(api.get(caminho, admin, 200).path("responsavelId").isNull()).isTrue();
    }

    @Test
    void responsavelDaConfiguracaoAusenteMantemNuloLimpaEUuidAltera() throws Exception {
        responsavelAusenteMantemNuloLimpaEUuidAltera("/inscricoes/configuracao");
    }

    @Test
    void responsavelDoLinkDoQuestionarioAusenteMantemNuloLimpaEUuidAltera() throws Exception {
        String padrao = null;
        for (JsonNode link : api.get("/inscricoes/links", admin, 200)) {
            if (link.path("padrao").asBoolean()) padrao = link.path("id").asString();
        }
        assertThat(padrao).isNotNull();
        responsavelAusenteMantemNuloLimpaEUuidAltera("/questionarios/" + padrao + "/link");
    }
}
