package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.agente.UsoDoProvedor;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** "Trazer um link ou print", com o provedor simulado. Endereços, nomes e textos fictícios. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class ReferenciaIntegrationTest extends AbstractIntegrationTest {

    private static final String NOTICIA = "https://www.exemplo.org/noticias/rotina-de-treino";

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

    private static byte[] png() throws IOException {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(20, 30, BufferedImage.TYPE_INT_RGB), "png", saida);
        return saida.toByteArray();
    }

    private JsonNode enviar(JsonNode login, String link, byte[] arquivo, int esperado) throws Exception {
        var pedido = MockMvcRequestBuilders.multipart("/posts/referencia");
        if (arquivo != null) {
            pedido.file(new MockMultipartFile("arquivo", "print.png", "image/png", arquivo));
        }
        if (link != null) {
            pedido.param("link", link);
        }
        pedido.header(HttpHeaders.AUTHORIZATION, "Bearer " + login.get("accessToken").asString());
        var resposta = mvc.perform(pedido).andReturn().getResponse();
        String corpo = resposta.getContentAsString(StandardCharsets.UTF_8);
        assertThat(resposta.getStatus()).as(corpo).isEqualTo(esperado);
        return corpo.isBlank() ? null : json.readTree(corpo);
    }

    private long disponivel() throws Exception {
        return api.get("/posts/referencia", admin, 200).get("disponivel").asLong();
    }

    private void saldo(int avulso) throws Exception {
        // A linha do saldo nasce no primeiro pedido.
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Lista curta sobre organizar a semana."));
        enviar(admin, null, png(), 200);
        jdbc.update("update agente_saldo set saldo_avulso = ? where consultoria_id = "
                + "(select consultoria_id from usuario where id = ?::uuid)", avulso, admin.path("usuario").path("id").asString());
        ProvedorDoAgenteDeTeste.limpar();
    }

    private void responder(String texto) {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto(texto));
    }

    /** A resposta de uma busca que devolveu {@code endereco}. */
    private void busca(String endereco, String texto) {
        busca(endereco, texto, ProvedorDoAgenteDeTeste.USO);
    }

    private void busca(String endereco, String texto, UsoDoProvedor uso) {
        ArrayNode c = json.createArrayNode();
        c.addObject().put("type", "server_tool_use").put("name", "web_search").put("id", "srvtoolu_1");
        c.addObject().put("type", "web_search_tool_result").put("tool_use_id", "srvtoolu_1").putArray("content")
                .addObject().put("type", "web_search_result").put("url", endereco);
        c.addObject().put("type", "text").put("text", texto);
        ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(c, "end_turn", uso));
    }

    @Test
    void leOPrintCobraELimpaOQueCitaPessoaParaPassarNoPedidoDoPost(CapturedOutput saida) throws Exception {
        api.post("/alunos", admin, Map.of("nome", "Zuleica Fictícia Prado"), 200);
        JsonNode antes = api.get("/posts/referencia", admin, 200);
        assertThat(antes.get("creditosDoPrint").asLong()).isEqualTo(2);
        assertThat(antes.get("creditosDoLink").asLong()).isEqualTo(14);
        assertThat(antes.get("leImagem").asBoolean()).isTrue();

        responder("Lista curta sobre organizar a semana, do @perfil_ficticio. Zuleica Prado aparece no fim. "
                + "Fale em 11 98888-7777. Fecha com uma pergunta.");
        JsonNode r = enviar(admin, "https://www.instagram.com/p/ficticio", png(), 200);

        assertThat(r.get("resumo").asString()).isEqualTo("Lista curta sobre organizar a semana, do . Fecha com uma pergunta.");
        assertThat(r.get("creditos").asLong()).isEqualTo(1);
        assertThat(disponivel()).isEqualTo(antes.get("disponivel").asLong() - 1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).contains("\"type\":\"image\"", "image/jpeg", "nunca")
                // O link não é usado com o print.
                .doesNotContain("instagram.com");
        assertThat(jdbc.queryForObject("select count(*) from agente_fonte where consultoria_id = "
                + "(select consultoria_id from usuario where id = ?::uuid)", Integer.class,
                admin.path("usuario").path("id").asString())).isZero();
        assertThat(saida).doesNotContain("organizar a semana");
    }

    @Test
    void recusaNaoCobra() throws Exception {
        saldo(50);
        long antes = disponivel();
        for (String texto : new String[] {"RECUSAR", "Fala de testosterona no treino.", "Zuleica em www.exemplo.org."}) {
            responder(texto);
            assertThat(enviar(admin, null, png(), 422).get("codigo").asString()).isEqualTo("REFERENCIA_RECUSADA");
        }
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        enviar(admin, null, png(), 503);
        assertThat(disponivel()).isEqualTo(antes);
    }

    @Test
    void arquivoQueNaoEImagemERedeSocialSemPrintNaoChamamNinguem() throws Exception {
        assertThat(enviar(admin, null, "%PDF-1.7 ficticio".getBytes(StandardCharsets.US_ASCII), 422).get("codigo").asString())
                .isEqualTo("FONTE_FORMATO_NAO_ACEITO");
        for (String link : new String[] {"https://www.instagram.com/p/x", "https://vm.tiktok.com/x", "https://youtu.be/x"}) {
            assertThat(enviar(admin, link, null, 422).get("codigo").asString()).as(link).isEqualTo("REFERENCIA_PEDE_PRINT");
        }
        for (String link : new String[] {"http://exemplo.org/a", "https://127.0.0.1/a", "https://[::1]/a", "https://localhost/a",
                "https://servidor.internal/a", "https://usuario@exemplo.org/a", "https://exemplo.org:8443/a", "file:///etc/passwd"}) {
            assertThat(enviar(admin, link, null, 422).get("codigo").asString()).as(link).isEqualTo("REFERENCIA_INVALIDA");
        }
        enviar(admin, null, null, 422);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }

    @Test
    void noticiaVaiSoPelaBuscaDoProvedorRestritaAoSiteEPagaABusca() throws Exception {
        saldo(50);
        long antes = disponivel();
        busca("https://exemplo.org/noticias/rotina-de-treino/", "Matéria sobre organizar a rotina.");
        JsonNode r = enviar(admin, NOTICIA + "?origem=abc123#topo", null, 200);

        assertThat(r.get("resumo").asString()).isEqualTo("Matéria sobre organizar a rotina.");
        // Uma busca (US$ 0,01) mais os tokens.
        assertThat(r.get("creditos").asLong()).isEqualTo(11);
        assertThat(disponivel()).isEqualTo(antes - 11);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst())
                .contains("web_search_20250305", "\"max_uses\":1", "\"allowed_domains\":[\"exemplo.org\"]", NOTICIA)
                .doesNotContain("abc123");
    }

    @Test
    void naoCobraMaisQueOPrevistoMostradoNaTela() throws Exception {
        saldo(50);
        long antes = disponivel();
        long previsto = api.get("/posts/referencia", admin, 200).get("creditosDoLink").asLong();
        // A busca gastou muito além do previsto.
        busca("https://exemplo.org/noticias/rotina-de-treino/", "Matéria sobre organizar a rotina.",
                new UsoDoProvedor(100_000, 1_500, 0, 0));

        assertThat(enviar(admin, NOTICIA, null, 200).get("creditos").asLong()).isEqualTo(previsto);
        assertThat(disponivel()).isEqualTo(antes - previsto);
    }

    @Test
    void enderecoQueABuscaNaoAchaOuQueFalhaNaoCobra() throws Exception {
        saldo(50);
        long antes = disponivel();
        busca("https://exemplo.org/outra-pagina", "Outra coisa.");
        assertThat(enviar(admin, NOTICIA, null, 422).get("codigo").asString()).isEqualTo("REFERENCIA_NAO_LIDA");
        busca(NOTICIA + "?id=9", "Outra matéria no mesmo caminho.");
        assertThat(enviar(admin, NOTICIA + "?id=5", null, 422).get("codigo").asString()).isEqualTo("REFERENCIA_NAO_LIDA");
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        assertThat(enviar(admin, NOTICIA, null, 422).get("codigo").asString()).isEqualTo("REFERENCIA_NAO_LIDA");
        assertThat(disponivel()).isEqualTo(antes);
    }

    @Test
    void semCreditoOuSemPermissaoNaoChama() throws Exception {
        // A franquia da suíte é de 5 créditos: não dá para a busca (14).
        assertThat(enviar(admin, NOTICIA, null, 409).get("codigo").asString()).isEqualTo("CREDITOS_IA_ESGOTADOS");
        String perfil = api.post("/perfis", admin, Map.of("nome", "Posts sem assistente",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("POST_ALTERAR"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/posts/referencia", sem, 403);
        enviar(sem, null, png(), 403);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }
}
