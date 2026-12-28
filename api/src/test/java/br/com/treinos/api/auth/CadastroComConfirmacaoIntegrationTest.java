package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.termos.Termos;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Cadastro público de treinador em dois passos (pedido + confirmação pelo link no e-mail): o pedido responde sempre o mesmo 202 e
 * nada nasce em {@code usuario} nem em {@code consultoria} antes da confirmação; o link vai no fragmento; a confirmação cria a conta
 * como o cadastro direto criava; qualquer link inválido dá a mesma resposta. O caso do convite da Central está em
 * {@link CadastroEProvisionamentoIntegrationTest}; os limites, o fechado e o sem e-mail de verdade, nas suas classes. Só dados
 * fictícios, e-mails únicos.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class CadastroComConfirmacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    @Test
    void pedidoRespondeOMesmo202ParaEmailNovoEExistenteENadaNasceAntesDaConfirmacao() throws Exception {
        String existente = ApiDeTeste.emailUnico("ja-tem-conta");
        api.cadastrarTreinador(existente);
        String novo = ApiDeTeste.emailUnico("novo");
        int antes = ApiDeTeste.mensagensDeCadastro(novo).size();

        MvcResult comConta = pedir(existente.toUpperCase(Locale.ROOT));
        MvcResult semConta = pedir(novo);

        assertThat(comConta.getResponse().getStatus()).isEqualTo(202);
        assertThat(semConta.getResponse().getStatus()).isEqualTo(202);
        assertThat(json.readTree(semConta.getResponse().getContentAsString())).isEqualTo(json.readTree("{\"aceito\":true}"));
        assertThat(comConta.getResponse().getContentAsString()).isEqualTo(semConta.getResponse().getContentAsString());
        assertThat(cabecalhos(comConta.getResponse())).isEqualTo(cabecalhos(semConta.getResponse()));

        // O existente não grava pedido (prova síncrona: o envio só sai depois da gravação) nem recebe nada.
        assertThat(pedidos(existente)).isZero();
        EnviadorDeEmail.Mensagem mensagem = ApiDeTeste.aguardarMensagemDeCadastro(novo, antes);
        assertThat(ApiDeTeste.mensagensDeCadastro(existente)).isEmpty();

        // O novo tem só o pedido: nada em usuario nem em consultoria, e o banco guarda o hash do código, nunca o código.
        String codigo = ApiDeTeste.codigoDoCadastro(mensagem);
        assertThat(usuarios(novo)).isZero();
        assertThat(consultorias("Consultoria " + novo)).isZero();
        assertThat(pedidos(novo)).isEqualTo(1);
        assertThat(banco.queryForObject("select codigo_hash from cadastro_pendente where email = ?", String.class, novo))
                .isEqualTo(OpaqueTokenGenerator.hash(codigo)).isNotEqualTo(codigo);
        Instant expira = banco.queryForObject("select expira_em from cadastro_pendente where email = ?", Timestamp.class, novo)
                .toInstant();
        assertThat(expira).isBetween(Instant.now().plus(Duration.ofHours(47)), Instant.now().plus(Duration.ofHours(49)));

        // O link vai no fragmento (fora do log de acesso) e o texto é fixo: nada do que a pessoa digitou.
        assertThat(mensagem.texto()).contains("/cadastro-confirmar#codigo=" + codigo)
                .doesNotContain("Pessoa Fictícia").doesNotContain("Consultoria " + novo);
        assertThat(mensagem.assunto()).doesNotContain(novo);
    }

    @Test
    void confirmacaoCriaConsultoriaUsuarioReceitasESessaoSemEmailNemCodigoNoLog(CapturedOutput saida) throws Exception {
        String email = ApiDeTeste.emailUnico("confirma");
        String codigo = pedirECodigo(email);

        JsonNode login = confirmar(codigo, ApiDeTeste.SENHA, 200);

        assertThat(login.path("accessToken").asString()).isNotBlank();
        assertThat(login.path("refreshToken").asString()).isNotBlank();
        assertThat(login.path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        assertThat(login.path("marca").path("nome").asString()).isEqualTo("Consultoria " + email);
        api.get("/eu", login, 200);
        UUID consultoria = banco.queryForObject("select consultoria_id from usuario where lower(email) = ?", UUID.class, email);
        assertThat(usuarios(email)).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from receita where consultoria_id = ?", Integer.class, consultoria))
                .as("receitas padrão").isPositive();
        assertThat(pedidos(email)).as("o pedido some na confirmação").isZero();
        // Sem a integração com a Central (padrão do teste) o cadastro é o de sempre: sem teste local e sem pedido à Central.
        assertThat(banco.queryForObject("select count(*) from direitos_locais where consultoria_id = ?", Integer.class, consultoria)).isZero();
        assertThat(banco.queryForObject("select count(*) from central_saida where consultoria_id = ?", Integer.class, consultoria)).isZero();

        // A senha da confirmação é a da conta; o link é de uso único.
        assertThat(status(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(email, ApiDeTeste.SENHA)))).isEqualTo(200);
        assertThat(confirmar(codigo, ApiDeTeste.SENHA, 404).path("codigo").asString()).isEqualTo("CADASTRO_LINK_INVALIDO");

        assertThat(saida.getAll()).as("log e saída do processo").doesNotContain(email).doesNotContain(codigo);
    }

    @Test
    void semOAceiteMarcadoNaoHaContaEOLinkContinuaValendo() throws Exception {
        String email = ApiDeTeste.emailUnico("sem-aceite");
        String codigo = pedirECodigo(email);
        Map<String, Object> semCampo = new LinkedHashMap<>(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "versaoTermos", Termos.VERSAO));
        Map<String, Object> nulo = new LinkedHashMap<>(semCampo);
        nulo.put("aceitouTermos", null);
        Map<String, Object> falso = new LinkedHashMap<>(semCampo);
        falso.put("aceitouTermos", false);

        for (Map<String, Object> corpo : List.of(semCampo, nulo, falso)) {
            MvcResult r = enviarConfirmacao(corpo);
            assertThat(r.getResponse().getStatus()).isEqualTo(400);
            assertThat(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).contains("aceitouTermos");
        }

        assertThat(usuarios(email)).isZero();
        assertThat(consultorias("Consultoria " + email)).isZero();
        confirmar(codigo, ApiDeTeste.SENHA, 200);
    }

    @Test
    void versaoAntigaDosTermosEh409SemContaEOLinkContinuaValendo() throws Exception {
        String email = ApiDeTeste.emailUnico("termos-antigos");
        String codigo = pedirECodigo(email);

        MvcResult r = enviarConfirmacao(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true,
                "versaoTermos", "2000-01-01"));

        assertThat(r.getResponse().getStatus()).isEqualTo(409);
        assertThat(json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).path("codigo").asString())
                .isEqualTo("TERMOS_DESATUALIZADOS");
        assertThat(usuarios(email)).isZero();
        assertThat(consultorias("Consultoria " + email)).isZero();
        confirmar(codigo, ApiDeTeste.SENHA, 200);
    }

    @Test
    void confirmacaoGravaOAceiteComVersaoEInstanteEAContaNasceSemPendencia() throws Exception {
        String email = ApiDeTeste.emailUnico("aceite");
        String codigo = pedirECodigo(email);
        Instant antes = Instant.now().minusSeconds(1);

        JsonNode login = confirmar(codigo, ApiDeTeste.SENHA, 200);

        String usuarioId = login.path("usuario").path("id").asString();
        var aceite = banco.queryForMap("select versao, aceito_em, consultoria_id from aceite_termo where usuario_id = ?::uuid", usuarioId);
        assertThat(aceite.get("versao")).isEqualTo(Termos.VERSAO);
        assertThat(((Timestamp) aceite.get("aceito_em")).toInstant()).isBetween(antes, Instant.now());
        assertThat(aceite.get("consultoria_id"))
                .isEqualTo(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuarioId));
        assertThat(api.get("/eu", login, 200).path("termosPendentes").asBoolean()).isFalse();
        assertThat(banco.queryForObject("select count(*) from auditoria where usuario_id = ?::uuid and acao = 'TERMOS_ACEITOS'",
                Integer.class, usuarioId)).isEqualTo(1);
    }

    @Test
    void aTelaDoLinkRecebeONomeDeQuemPediuSemGastarOLink() throws Exception {
        String codigo = pedirECodigo(ApiDeTeste.emailUnico("nome"));

        MvcResult r = consultar(codigo);

        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        assertThat(json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)))
                .isEqualTo(json.readTree("{\"nome\":\"Pessoa Fictícia\"}"));
        confirmar(codigo, ApiDeTeste.SENHA, 200);
        for (MvcResult invalido : List.of(consultar(codigo), consultar(OpaqueTokenGenerator.gerar()))) {
            assertThat(invalido.getResponse().getStatus()).isEqualTo(404);
            assertThat(invalido.getResponse().getContentAsString()).contains("CADASTRO_LINK_INVALIDO");
        }
    }

    @Test
    void confirmacaoComoClienteWebRecebeOCookieDeRefreshSemCsrf() throws Exception {
        String email = ApiDeTeste.emailUnico("web");
        String codigo = pedirECodigo(email);

        MvcResult r = mvc.perform(post("/auth/cadastro-treinador/confirmar").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO)))).andReturn();

        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        JsonNode corpo = json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(corpo.path("accessToken").asString()).isNotBlank();
        assertThat(corpo.has("refreshToken")).isFalse();
        assertThat(r.getResponse().getHeaders(HttpHeaders.SET_COOKIE)).anySatisfy(c ->
                assertThat(c).startsWith("TREINOS_REFRESH=").contains("HttpOnly"));
    }

    @Test
    void codigoInexistenteMalformadoVencidoUsadoOuDeEmailQueJaTemContaDaoAMesmaResposta() throws Exception {
        JsonNode inexistente = confirmar(OpaqueTokenGenerator.gerar(), ApiDeTeste.SENHA, 404);
        JsonNode malformado = confirmar("isto não é um código!", ApiDeTeste.SENHA, 404);

        String vencidoEmail = ApiDeTeste.emailUnico("vencido");
        String vencidoCodigo = pedirECodigo(vencidoEmail);
        banco.update("update cadastro_pendente set expira_em = now() - interval '1 minute' where email = ?", vencidoEmail);
        JsonNode vencido = confirmar(vencidoCodigo, ApiDeTeste.SENHA, 404);
        assertThat(usuarios(vencidoEmail)).isZero();

        String usadoCodigo = pedirECodigo(ApiDeTeste.emailUnico("usado"));
        confirmar(usadoCodigo, ApiDeTeste.SENHA, 200);
        JsonNode usado = confirmar(usadoCodigo, ApiDeTeste.SENHA, 404);

        // O e-mail ganha conta por outro caminho (convite da equipe aceito) entre o pedido e a confirmação.
        String convidado = ApiDeTeste.emailUnico("convidado");
        String convidadoCodigo = pedirECodigo(convidado);
        JsonNode treinador = api.novoTreinador();
        String perfil = api.get("/perfis", treinador, 200).get(0).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Pessoa Convidada", "email", convidado, "perfilId", perfil), 200);
        api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        JsonNode jaTemConta = confirmar(convidadoCodigo, ApiDeTeste.SENHA, 404);
        assertThat(consultorias("Consultoria " + convidado)).as("nenhuma consultoria nova").isZero();

        for (JsonNode erro : List.of(malformado, vencido, usado, jaTemConta)) {
            assertThat(erro.path("codigo").asString()).isEqualTo("CADASTRO_LINK_INVALIDO");
            assertThat(erro.path("message").asString()).isEqualTo(inexistente.path("message").asString());
        }
        assertThat(inexistente.path("codigo").asString()).isEqualTo("CADASTRO_LINK_INVALIDO");
    }

    @Test
    void novoPedidoDoMesmoEmailInvalidaOLinkAntigo() throws Exception {
        String email = ApiDeTeste.emailUnico("de-novo");
        String antigo = pedirECodigo(email);
        String novo = pedirECodigo(email);

        assertThat(novo).isNotEqualTo(antigo);
        assertThat(pedidos(email)).as("um pedido por e-mail").isEqualTo(1);
        confirmar(antigo, ApiDeTeste.SENHA, 404);
        confirmar(novo, ApiDeTeste.SENHA, 200);
    }

    @Test
    void configuracaoPublicaDizQueOCadastroEstaAberto() throws Exception {
        MvcResult r = mvc.perform(get("/publico/configuracao")).andReturn();
        JsonNode configuracao = json.readTree(r.getResponse().getContentAsString());
        assertThat(configuracao.path("cadastroAberto").asBoolean()).isTrue();
        assertThat(configuracao.path("cadastroValidadeHoras").asInt()).isEqualTo(48);
    }

    @Test
    void emailComMaisDe200CaracteresEhRecusadoComoOsDemaisCampos() throws Exception {
        // Válido pelo formato (local até 64, rótulos até 63), mas com 217 caracteres: a Central recusaria o registro do teste grátis.
        String longo = "a".repeat(64) + "@" + "d".repeat(63) + "." + "e".repeat(63) + "." + "f".repeat(20) + ".com";
        assertThat(longo).hasSizeGreaterThan(200);

        assertThat(pedir(longo).getResponse().getStatus()).isEqualTo(400);

        assertThat(banco.queryForObject("select count(*) from cadastro_pendente where lower(email) = lower(?)", Integer.class, longo)).isZero();
    }

    // ---- ajudantes ----

    private MvcResult pedir(String email) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Consultoria " + email.toLowerCase(Locale.ROOT), "Pessoa Fictícia", email)))).andReturn();
    }

    /** Pede o cadastro e devolve o código do link que chegou no e-mail. */
    private String pedirECodigo(String email) throws Exception {
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();
        assertThat(pedir(email).getResponse().getStatus()).isEqualTo(202);
        return ApiDeTeste.codigoDoCadastro(ApiDeTeste.aguardarMensagemDeCadastro(email, antes));
    }

    private MvcResult enviarConfirmacao(Map<String, Object> corpo) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador/confirmar").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andReturn();
    }

    /** Sem o cabeçalho de cliente nativo: rota pública, sem CSRF. */
    private MvcResult consultar(String codigo) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador/consultar").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo)))).andReturn();
    }

    private JsonNode confirmar(String codigo, String senha, int esperado) throws Exception {
        MvcResult r = enviarConfirmacao(Map.of("codigo", codigo, "senha", senha, "aceitouTermos", true, "versaoTermos", Termos.VERSAO));
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    private int status(MockHttpServletRequestBuilder req) throws Exception {
        return mvc.perform(req).andReturn().getResponse().getStatus();
    }

    /** Cabeçalhos da resposta, menos o id da requisição (único por chamada); de cada cookie, só o nome (o valor é sorteado). */
    static Map<String, List<String>> cabecalhos(MockHttpServletResponse resposta) {
        Map<String, List<String>> todos = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (String nome : resposta.getHeaderNames()) {
            if (nome.toLowerCase(Locale.ROOT).contains("request-id")) {
                continue;
            }
            List<String> valores = resposta.getHeaders(nome);
            if (HttpHeaders.SET_COOKIE.equalsIgnoreCase(nome)) {
                valores = valores.stream().map(c -> c.substring(0, Math.max(0, c.indexOf('=')))).sorted().toList();
            }
            todos.put(nome, valores);
        }
        return todos;
    }

    private int pedidos(String email) {
        return banco.queryForObject("select count(*) from cadastro_pendente where lower(email) = lower(?)", Integer.class, email);
    }

    private int usuarios(String email) {
        return banco.queryForObject("select count(*) from usuario where lower(email) = lower(?)", Integer.class, email);
    }

    private int consultorias(String nome) {
        return banco.queryForObject("select count(*) from consultoria where nome = ?", Integer.class, nome);
    }
}
