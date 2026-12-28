package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.integracao.HmacAssinatura;
import br.com.treinos.api.integracao.IntegracaoFiltro;
import br.com.treinos.api.termos.Termos;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Cadastro com confirmação × provisionamento da Central (R1 e R3 do plano): só existe {@code usuario} com e-mail provado, então
 * quem confirmou e depois contrata é adotado ({@code VINCULADO}, sem convite); quem contrata antes de confirmar recebe a consultoria
 * da Central e a confirmação posterior não cria nada (409 enquanto o convite da Central não foi usado, link inválido depois). O
 * pedido com convite da Central pendente responde o mesmo 202 de um e-mail novo, sem gravar nem enviar. O provisionamento é
 * chamado pela rota assinada, como no {@code IntegracaoCentralIntegrationTest} (que não muda); ele não fala com a Central, então a
 * URL dela aqui não responde.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-a:" + CadastroEProvisionamentoIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-1",
        "treinos.integracao.chave-saida-segredo=" + CadastroEProvisionamentoIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.central-url=http://127.0.0.1:9",
        "treinos.integracao.produto=TREINOS"
})
class CadastroEProvisionamentoIntegrationTest extends AbstractIntegrationTest {

    // Segredos fictícios, só desta classe (Base64 de 48 bytes repetidos).
    static final String SEGREDO_ENTRADA = "RERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERE";
    static final String SEGREDO_SAIDA = "RUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVF";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    @Test
    void confirmadoEDepoisContratadoEAdotadoSemConvite() throws Exception {
        String email = ApiDeTeste.emailUnico("confirmado");
        JsonNode login = api.cadastrarTreinador(email);
        UUID consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());

        JsonNode resposta = provisionar(UUID.randomUUID(), email, 201);

        assertThat(resposta.path("tenantId").asString()).isEqualTo(consultoria.toString());
        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
        assertThat(resposta.path("administrador").has("convite")).isFalse();
        assertThat(convitesDaCentral(email)).isZero();
        api.get("/eu", login, 200);
    }

    @Test
    void contratarAntesDeConfirmarCriaAConsultoriaDaCentralEAConfirmacaoNaoCriaNada() throws Exception {
        String email = ApiDeTeste.emailUnico("contratou-antes");
        String codigo = pedirECodigo(email);

        JsonNode resposta = provisionar(UUID.randomUUID(), email, 201);
        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("CONVIDADO");
        UUID daCentral = UUID.fromString(resposta.path("tenantId").asString());

        MvcResult conflito = confirmar(codigo);
        assertThat(conflito.getResponse().getStatus()).isEqualTo(409);
        assertThat(json.readTree(conflito.getResponse().getContentAsString(StandardCharsets.UTF_8)).path("codigo").asString())
                .isEqualTo("CADASTRO_CONVITE_DA_CONTRATACAO");
        assertThat(usuarios(email)).as("nada criado").isZero();
        assertThat(consultorias("Consultoria " + email)).as("nenhuma consultoria do cadastro").isZero();

        // O administrador entra pelo convite da contratação, na consultoria da Central; o link do cadastro não vale mais.
        String link = resposta.path("administrador").path("convite").path("link").asString();
        JsonNode admin = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", link.substring(link.indexOf('#') + 1), "senha", ApiDeTeste.SENHA), 200);
        assertThat(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString())).isEqualTo(daCentral);
        assertThat(confirmar(codigo).getResponse().getStatus()).isEqualTo(404);
        assertThat(usuarios(email)).isEqualTo(1);
        assertThat(consultorias("Consultoria " + email)).isZero();
    }

    @Test
    void pedidoComConviteDaCentralPendenteRespondeOMesmo202SemGravarNemEnviar() throws Exception {
        String convidado = ApiDeTeste.emailUnico("convite-central");
        provisionar(UUID.randomUUID(), convidado, 201);
        String novo = ApiDeTeste.emailUnico("novo");
        int antes = ApiDeTeste.mensagensDeCadastro(novo).size();

        MvcResult comConvite = pedir(convidado);
        MvcResult semNada = pedir(novo);

        assertThat(comConvite.getResponse().getStatus()).isEqualTo(202);
        assertThat(semNada.getResponse().getStatus()).isEqualTo(202);
        assertThat(comConvite.getResponse().getContentAsString()).isEqualTo(semNada.getResponse().getContentAsString());
        assertThat(CadastroComConfirmacaoIntegrationTest.cabecalhos(comConvite.getResponse()))
                .isEqualTo(CadastroComConfirmacaoIntegrationTest.cabecalhos(semNada.getResponse()));
        // prova síncrona: o pedido é gravado antes de o envio sair; sem gravação, nada sai
        assertThat(pedidos(convidado)).isZero();
        ApiDeTeste.aguardarMensagemDeCadastro(novo, antes);
        assertThat(ApiDeTeste.mensagensDeCadastro(convidado)).isEmpty();
    }

    // ---- cadastro ----

    private MvcResult pedir(String email) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Consultoria " + email, "Pessoa Fictícia", email)))).andReturn();
    }

    private String pedirECodigo(String email) throws Exception {
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();
        assertThat(pedir(email).getResponse().getStatus()).isEqualTo(202);
        return ApiDeTeste.codigoDoCadastro(ApiDeTeste.aguardarMensagemDeCadastro(email, antes));
    }

    private MvcResult confirmar(String codigo) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador/confirmar").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO)))).andReturn();
    }

    // ---- provisionamento assinado (contrato v1) ----

    private JsonNode provisionar(UUID contratacao, String email, int esperado) throws Exception {
        String slug = "t" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        Map<String, Object> direitos = new LinkedHashMap<>();
        direitos.put("contratacaoId", contratacao);
        direitos.put("produto", "TREINOS");
        direitos.put("tenantId", null);
        direitos.put("versao", 1);
        direitos.put("situacao", "ATIVA");
        direitos.put("acessoLiberado", true);
        direitos.put("motivoBloqueio", null);
        direitos.put("plano", Map.of("codigo", "pro", "nome", "Profissional"));
        direitos.put("limites", Map.of("alunos_ativos", 50));
        direitos.put("funcionalidades", List.of("pdf"));
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("contratacaoId", contratacao);
        corpo.put("clienteId", UUID.randomUUID());
        corpo.put("instancia", Map.of("nome", "Consultoria da Central " + slug, "slug", slug));
        corpo.put("administrador", Map.of("nome", "Admin Fictício", "email", email));
        corpo.put("direitos", direitos);

        byte[] bytes = json.writeValueAsString(corpo).getBytes(StandardCharsets.UTF_8);
        String caminho = "/integracao/v1/instancias";
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        String assinatura = HmacAssinatura.assinar(Base64.getDecoder().decode(SEGREDO_ENTRADA), "POST", caminho, timestamp, nonce, bytes);
        MvcResult r = mvc.perform(post(caminho).header(IntegracaoFiltro.CHAVE, "entrada-a")
                .header(IntegracaoFiltro.TIMESTAMP, timestamp).header(IntegracaoFiltro.NONCE, nonce)
                .header(IntegracaoFiltro.ASSINATURA, assinatura).header("Idempotency-Key", contratacao.toString())
                .contentType(MediaType.APPLICATION_JSON).content(bytes)).andReturn();
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return json.readTree(texto);
    }

    // ---- consultas filtradas pelo e-mail do teste ----

    private int convitesDaCentral(String email) {
        return banco.queryForObject("select count(*) from usuario_convite where criado_por is null and lower(email) = ?",
                Integer.class, email);
    }

    private int pedidos(String email) {
        return banco.queryForObject("select count(*) from cadastro_pendente where email = ?", Integer.class, email);
    }

    private int usuarios(String email) {
        return banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email);
    }

    private int consultorias(String nome) {
        return banco.queryForObject("select count(*) from consultoria where nome = ?", Integer.class, nome);
    }
}
