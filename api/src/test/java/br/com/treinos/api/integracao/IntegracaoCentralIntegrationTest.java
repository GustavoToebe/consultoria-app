package br.com.treinos.api.integracao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.receitas.SemanasPadrao;
import br.com.treinos.api.tenant.TenantContext;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integração com a Central ponta a ponta: filtro HMAC, provisionamento (criar, repetir, adotar, recusar), direitos,
 * bloqueio de acesso, sincronização e Minha conta contra uma Central de mentira que confere a assinatura.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.conta.contratar-e-pagar-no-app=true",
        "treinos.integracao.ativa=true",
        "treinos.integracao.bloqueio-ativo=true",
        "treinos.integracao.chaves-entrada=entrada-a:" + IntegracaoCentralIntegrationTest.SEGREDO_ENTRADA_A
                + ",entrada-b:" + IntegracaoCentralIntegrationTest.SEGREDO_ENTRADA_B,
        "treinos.integracao.chave-saida-id=saida-1",
        "treinos.integracao.chave-saida-segredo=" + IntegracaoCentralIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS"
})
class IntegracaoCentralIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA_A = "QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB";
    static final String SEGREDO_ENTRADA_B = "QkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJC";
    static final String SEGREDO_SAIDA = "Q0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0ND";

    private static final byte[] BYTES_A = Base64.getDecoder().decode(SEGREDO_ENTRADA_A);
    private static final byte[] BYTES_B = Base64.getDecoder().decode(SEGREDO_ENTRADA_B);
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);

    /** Central de mentira: confere a assinatura de saída e devolve o que o teste armou. */
    static final class CentralFalsa {
        final HttpServer servidor;
        final AtomicReference<String> direitos = new AtomicReference<>("{\"itens\":[],\"total\":0}");
        final AtomicReference<Integer> statusMinhaConta = new AtomicReference<>(200);
        final AtomicReference<String> minhaConta = new AtomicReference<>("{}");
        final AtomicReference<Integer> statusLink = new AtomicReference<>(200);
        final AtomicReference<String> link = new AtomicReference<>("{}");
        final AtomicReference<Integer> statusTransparente = new AtomicReference<>(200);
        final AtomicReference<String> respostaTransparente = new AtomicReference<>("{}");
        final AtomicReference<Integer> statusAbatimento = new AtomicReference<>(200);
        final AtomicReference<String> ultimoMetodo = new AtomicReference<>();
        final AtomicReference<String> ultimoCaminho = new AtomicReference<>();
        final AtomicReference<String> ultimoCorpo = new AtomicReference<>();
        final AtomicReference<String> ultimoContentType = new AtomicReference<>();
        final AtomicReference<Boolean> assinaturaValida = new AtomicReference<>();
        /** Lida no instante em que a chamada de Minha conta chega (conexões do banco em uso naquela hora). */
        final AtomicReference<Supplier<Integer>> sonda = new AtomicReference<>(() -> null);
        final AtomicReference<Integer> sondaNaChamada = new AtomicReference<>();

        CentralFalsa() {
            try {
                servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            servidor.createContext("/", troca -> {
                byte[] corpoReq = troca.getRequestBody().readAllBytes();
                String caminho = troca.getRequestURI().getRawPath()
                        + (troca.getRequestURI().getRawQuery() == null ? "" : "?" + troca.getRequestURI().getRawQuery());
                var h = troca.getRequestHeaders();
                String esperada = HmacAssinatura.assinar(BYTES_SAIDA, troca.getRequestMethod(), caminho,
                        h.getFirst(IntegracaoFiltro.TIMESTAMP), h.getFirst(IntegracaoFiltro.NONCE), corpoReq);
                boolean valida = "saida-1".equals(h.getFirst(IntegracaoFiltro.CHAVE))
                        && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                ultimoCaminho.set(caminho);
                ultimoMetodo.set(troca.getRequestMethod());
                ultimoCorpo.set(new String(corpoReq, StandardCharsets.UTF_8));
                ultimoContentType.set(h.getFirst("Content-Type"));
                assinaturaValida.set(valida);
                int codigo;
                String corpo;
                if (!valida) {
                    codigo = 401;
                    corpo = "{}";
                } else if (caminho.endsWith("/link-de-pagamento")) {
                    codigo = statusLink.get();
                    corpo = link.get();
                } else if (caminho.endsWith("/asaas/pix") || caminho.endsWith("/situacao")) {
                    sondaNaChamada.set(sonda.get().get());
                    codigo = statusTransparente.get();
                    corpo = respostaTransparente.get();
                } else if (caminho.endsWith("/abatimentos-split")) {
                    codigo = statusAbatimento.get();
                    corpo = "{\"ok\":true}";
                } else if (caminho.contains("/minha-conta")) {
                    sondaNaChamada.set(sonda.get().get());
                    codigo = statusMinhaConta.get();
                    corpo = minhaConta.get();
                } else {
                    codigo = 200;
                    corpo = direitos.get();
                }
                byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
                troca.getResponseHeaders().add("Content-Type", "application/json");
                troca.sendResponseHeaders(codigo, bytes.length);
                troca.getResponseBody().write(bytes);
                troca.close();
            });
            servidor.start();
        }

        String url() {
            return "http://127.0.0.1:" + servidor.getAddress().getPort();
        }
    }

    static final CentralFalsa CENTRAL = new CentralFalsa();

    @DynamicPropertySource
    static void propriedadesDaCentral(DynamicPropertyRegistry registry) {
        registry.add("treinos.integracao.central-url", CENTRAL::url);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private javax.sql.DataSource dataSource;
    @Autowired private JdbcTemplate jdbc;
    @MockitoSpyBean private ReceitaService receitas;
    @Autowired private SincronizacaoDireitosService sincronizacao;
    @Autowired private ContaLocalRepositorio contas;
    @Autowired private AbatimentoSplitCentralService abatimentoSplit;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        CENTRAL.statusMinhaConta.set(200);
        CENTRAL.direitos.set("{\"itens\":[],\"total\":0}");
    }

    // ---- chamadas assinadas ----

    private MvcResult chamar(String metodo, String caminho, Object corpo, String chave, byte[] segredo, String timestamp,
                             String nonce, UUID idempotencia) throws Exception {
        byte[] bytes = corpo == null ? new byte[0] : json.writeValueAsString(corpo).getBytes(StandardCharsets.UTF_8);
        String assinatura = HmacAssinatura.assinar(segredo, metodo, caminho, timestamp, nonce, bytes);
        return executar(metodo, caminho, bytes, chave, timestamp, nonce, assinatura, idempotencia);
    }

    private MvcResult executar(String metodo, String caminho, byte[] bytes, String chave, String timestamp, String nonce,
                               String assinatura, UUID idempotencia) throws Exception {
        MockHttpServletRequestBuilder req = MockMvcRequestBuilders.request(HttpMethod.valueOf(metodo), caminho);
        if (chave != null) {
            req.header(IntegracaoFiltro.CHAVE, chave);
        }
        req.header(IntegracaoFiltro.TIMESTAMP, timestamp).header(IntegracaoFiltro.NONCE, nonce)
                .header(IntegracaoFiltro.ASSINATURA, assinatura);
        if (idempotencia != null) {
            req.header("Idempotency-Key", idempotencia.toString());
        }
        if (bytes.length > 0) {
            req.contentType(MediaType.APPLICATION_JSON).content(bytes);
        }
        return mvc.perform(req).andReturn();
    }

    private MvcResult central(String metodo, String caminho, Object corpo, UUID idempotencia) throws Exception {
        return chamar(metodo, caminho, corpo, "entrada-a", BYTES_A, agora(), UUID.randomUUID().toString(), idempotencia);
    }

    private JsonNode central(String metodo, String caminho, Object corpo, UUID idempotencia, int esperado) throws Exception {
        MvcResult r = central(metodo, caminho, corpo, idempotencia);
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    private static String agora() {
        return Long.toString(Instant.now().getEpochSecond());
    }

    private static Map<String, Object> direitos(UUID contratacao, UUID tenant, long versao, String situacao, boolean liberado) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("contratacaoId", contratacao);
        d.put("produto", "TREINOS");
        d.put("tenantId", tenant);
        d.put("versao", versao);
        d.put("situacao", situacao);
        d.put("acessoLiberado", liberado);
        d.put("motivoBloqueio", liberado ? null : "Inadimplência");
        d.put("plano", Map.of("codigo", "pro", "nome", "Profissional"));
        d.put("limites", Map.of("alunos_ativos", 50));
        d.put("funcionalidades", List.of("pdf"));
        d.put("campoFuturo", "ignorado");
        return d;
    }

    private static Map<String, Object> pedido(UUID contratacao, String email, String slug) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("contratacaoId", contratacao);
        corpo.put("clienteId", UUID.randomUUID());
        corpo.put("instancia", Map.of("nome", "Consultoria " + slug, "slug", slug));
        corpo.put("administrador", Map.of("nome", "Admin Teste", "email", email));
        corpo.put("direitos", direitos(contratacao, null, 1, "ATIVA", true));
        return corpo;
    }

    private static String slugUnico() {
        return "t" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private JsonNode provisionar(UUID contratacao, String email) throws Exception {
        return central("POST", "/integracao/v1/instancias", pedido(contratacao, email, slugUnico()), contratacao, 201);
    }

    private static String codigoDoConvite(JsonNode resposta) {
        String link = resposta.path("administrador").path("convite").path("link").asString();
        return link.substring(link.indexOf('#') + 1);
    }

    private void assertCodigo(MvcResult r, int status, String codigo) throws Exception {
        assertThat(r.getResponse().getStatus()).isEqualTo(status);
        assertThat(json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8)).path("codigo").asString())
                .isEqualTo(codigo);
    }

    // ---- filtro HMAC ----

    @Test
    void recusaChamadasSemAssinaturaValida() throws Exception {
        String ts = agora();
        String nonce = UUID.randomUUID().toString();
        String caminho = "/integracao/v1/saude";
        String boa = HmacAssinatura.assinar(BYTES_A, "GET", caminho, ts, nonce, new byte[0]);
        byte[] vazio = new byte[0];

        assertThat(executar("GET", caminho, vazio, null, ts, nonce, boa, null).getResponse().getStatus()).isEqualTo(401);
        assertCodigo(executar("GET", caminho, vazio, "desconhecida", ts, nonce, boa, null), 401, "CHAVE_DESCONHECIDA");
        assertCodigo(executar("GET", caminho, vazio, "entrada-a", ts, nonce, "v1=" + "0".repeat(64), null),
                401, "ASSINATURA_INVALIDA");
        // Assinada com o segredo da outra chave.
        assertCodigo(executar("GET", caminho, vazio, "entrada-a", ts, nonce,
                HmacAssinatura.assinar(BYTES_B, "GET", caminho, ts, nonce, vazio), null), 401, "ASSINATURA_INVALIDA");
        String velho = Long.toString(Instant.now().getEpochSecond() - 301);
        assertCodigo(executar("GET", caminho, vazio, "entrada-a", velho, nonce,
                HmacAssinatura.assinar(BYTES_A, "GET", caminho, velho, nonce, vazio), null), 401, "TIMESTAMP_FORA_DA_JANELA");
    }

    @Test
    void aceitaAsDuasChavesEBarraNonceRepetido() throws Exception {
        String nonce = UUID.randomUUID().toString();
        MvcResult ok = chamar("GET", "/integracao/v1/saude", null, "entrada-b", BYTES_B, agora(), nonce, null);
        assertThat(ok.getResponse().getStatus()).isEqualTo(200);
        assertThat(json.readTree(ok.getResponse().getContentAsString()).path("produto").asString()).isEqualTo("TREINOS");
        assertCodigo(chamar("GET", "/integracao/v1/saude", null, "entrada-b", BYTES_B, agora(), nonce, null), 401, "NONCE_REPETIDO");
    }

    @Test
    void assinaturaDoCaminhoIncluiAQuery() throws Exception {
        String ts = agora();
        String nonce = UUID.randomUUID().toString();
        String assinadaSemQuery = HmacAssinatura.assinar(BYTES_A, "GET", "/integracao/v1/recursos", ts, nonce, new byte[0]);
        assertCodigo(executar("GET", "/integracao/v1/recursos?x=1", new byte[0], "entrada-a", ts, nonce, assinadaSemQuery, null),
                401, "ASSINATURA_INVALIDA");
        assertThat(central("GET", "/integracao/v1/recursos?x=1", null, null, 200).isArray()).isTrue();
    }

    @Test
    void jwtDeUsuarioNaoAbreAIntegracao() throws Exception {
        var login = api.novoTreinador();
        mvc.perform(MockMvcRequestBuilders.get("/integracao/v1/saude").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().isUnauthorized());
    }

    // ---- provisionamento ----

    @Test
    void provisionaConsultoriaNovaComConviteECriaOPrimeiroAdministrador() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);

        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("CONVIDADO");
        assertThat(resposta.path("versaoDireitosAplicada").asLong()).isEqualTo(1);
        assertThat(resposta.path("administrador").path("convite").path("link").asString()).contains("/convite-equipe#");
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());

        JsonNode instancia = central("GET", "/integracao/v1/instancias/" + tenant, null, null, 200);
        assertThat(instancia.path("contratacaoId").asString()).isEqualTo(contratacao.toString());
        assertThat(instancia.path("acessoEfetivo").asBoolean()).isTrue();

        JsonNode login = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        assertThat(jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString())).isEqualTo(tenant);
        api.get("/eu", login, 200);
    }

    @Test
    void repeticaoComAMesmaChaveDevolve200SemOConviteEOutroCorpoDa409() throws Exception {
        UUID contratacao = UUID.randomUUID();
        Map<String, Object> corpo = pedido(contratacao, ApiDeTeste.emailUnico("admin"), slugUnico());
        MvcResult primeira = central("POST", "/integracao/v1/instancias", corpo, contratacao);
        assertThat(primeira.getResponse().getStatus()).isEqualTo(201);

        MvcResult repetida = central("POST", "/integracao/v1/instancias", corpo, contratacao);
        assertThat(repetida.getResponse().getStatus()).isEqualTo(200);
        assertThat(repetida.getResponse().getHeader("Idempotency-Replayed")).isEqualTo("true");
        JsonNode r1 = json.readTree(primeira.getResponse().getContentAsString());
        JsonNode r2 = json.readTree(repetida.getResponse().getContentAsString());
        assertThat(r2.path("tenantId").asString()).isEqualTo(r1.path("tenantId").asString());
        assertThat(r2.path("administrador").has("convite")).isFalse();

        Map<String, Object> outro = new LinkedHashMap<>(corpo);
        outro.put("instancia", Map.of("nome", "Outra", "slug", slugUnico()));
        assertThat(central("POST", "/integracao/v1/instancias", outro, contratacao).getResponse().getStatus()).isEqualTo(409);
    }

    @Test
    void chaveDeIdempotenciaPrecisaSerADaContratacao() throws Exception {
        UUID contratacao = UUID.randomUUID();
        assertThat(central("POST", "/integracao/v1/instancias", pedido(contratacao, ApiDeTeste.emailUnico("admin"), slugUnico()),
                UUID.randomUUID()).getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void adotaAConsultoriaDoAdministradorQueJaExiste() throws Exception {
        String email = ApiDeTeste.emailUnico("existente");
        var login = api.cadastrarTreinador(email);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        UUID contratacao = UUID.randomUUID();

        JsonNode resposta = central("POST", "/integracao/v1/instancias", pedido(contratacao, email.toUpperCase(java.util.Locale.ROOT), slugUnico()),
                contratacao, 201);
        assertThat(resposta.path("tenantId").asString()).isEqualTo(consultoria.toString());
        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
        assertThat(resposta.path("administrador").has("convite")).isFalse();

        // Outra contratação para a mesma consultoria é recusada; ela continua entrando normalmente.
        UUID outra = UUID.randomUUID();
        assertCodigo(central("POST", "/integracao/v1/instancias", pedido(outra, email, slugUnico()), outra),
                409, "CONSULTORIA_JA_VINCULADA");
        assertThat(jdbc.queryForObject("select contratacao_id from direitos_locais where consultoria_id = ?", UUID.class, consultoria))
                .isEqualTo(contratacao);
        api.get("/eu", login, 200);
    }

    @Test
    void recusaSlugEmUso() throws Exception {
        String slug = slugUnico();
        UUID a = UUID.randomUUID();
        central("POST", "/integracao/v1/instancias", pedido(a, ApiDeTeste.emailUnico("a"), slug), a, 201);
        UUID b = UUID.randomUUID();
        assertCodigo(central("POST", "/integracao/v1/instancias", pedido(b, ApiDeTeste.emailUnico("b"), slug), b), 422, "SLUG_EM_USO");
    }

    /**
     * D7 (V146, 09/12): o e-mail que já é aluno em outra consultoria não é adotado (aluno nunca leva consultoria), mas também não
     * bloqueia mais: a contratação ganha consultoria e administrador novos, e a mesma pessoa passa a escolher a conta no login.
     * Antes da V146 este pedido era 422 ADMINISTRADOR_INVALIDO (o e-mail era único no sistema todo).
     */
    @Test
    void emailQueJaEAlunoEmOutraConsultoriaProvisionaConsultoriaNova() throws Exception {
        var treinador = api.novoTreinador();
        var loginAluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Teste"));
        String emailAluno = loginAluno.path("usuario").path("email").asString();
        UUID contratacao = UUID.randomUUID();

        JsonNode resposta = provisionar(contratacao, emailAluno);

        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("CONVIDADO");
        UUID consultoriaNova = UUID.fromString(resposta.path("tenantId").asString());
        assertThat(consultoriaNova.toString()).isNotEqualTo(loginAluno.path("marca").path("id").asString());
        // O convite do administrador é aceito mesmo com o e-mail já usado por um aluno de outra consultoria.
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        JsonNode login = api.post("/auth/login", null, Map.of("email", emailAluno, "senha", ApiDeTeste.SENHA), 200);
        assertThat(login.path("escolha").path("contas").valueStream().map(c -> c.path("papel").asString()).toList())
                .containsExactlyInAnyOrder("ALUNO", "TREINADOR");
        assertThat(login.has("accessToken")).isFalse();
    }

    /** Com duas contas treinador no e-mail (V146), vale a fundadora administradora ativa, mesmo que a outra seja administradora. */
    @Test
    void entreDuasContasTreinadorVinculaAFundadora() throws Exception {
        String email = ApiDeTeste.emailUnico("duas");
        JsonNode fundador = api.cadastrarTreinador(email);
        var outra = api.novoTreinador();
        entrarPorConviteDeEquipe(outra, email, perfilDe(outra, "Administrador"));
        UUID contratacao = UUID.randomUUID();

        JsonNode resposta = provisionar(contratacao, email);

        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
        assertThat(resposta.path("tenantId").asString()).isEqualTo(fundador.path("marca").path("id").asString());
    }

    @Test
    void consultoriaCriadaPelaCentralNasceComAsReceitasPadraoEARepeticaoNaoDuplica() throws Exception {
        UUID contratacao = UUID.randomUUID();
        Map<String, Object> corpo = pedido(contratacao, ApiDeTeste.emailUnico("admin"), slugUnico());
        JsonNode resposta = central("POST", "/integracao/v1/instancias", corpo, contratacao, 201);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        Long modelos = jdbc.queryForObject("select count(*) from receita where consultoria_id = ?", Long.class, tenant);
        assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ? and tipo = 'METODOLOGIA'",
                Long.class, tenant)).isEqualTo(1L);
        // Mesma Idempotency-Key e mesmo corpo: devolve a resposta gravada, sem criar as receitas de novo.
        central("POST", "/integracao/v1/instancias", corpo, contratacao, 200);
        assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ?", Long.class, tenant))
                .isEqualTo(modelos);
    }

    @Test
    void falhaAoCriarAsReceitasPadraoNaoPerdeOConviteEOPrimeiroAcessoDoAdministradorCorrige() throws Exception {
        doThrow(new IllegalStateException("falha simulada")).when(receitas).garantirPadrao();
        JsonNode resposta;
        UUID tenant;
        try {
            UUID contratacao = UUID.randomUUID();
            resposta = central("POST", "/integracao/v1/instancias",
                    pedido(contratacao, ApiDeTeste.emailUnico("admin"), slugUnico()), contratacao, 201);
            tenant = UUID.fromString(resposta.path("tenantId").asString());
            assertThat(codigoDoConvite(resposta)).isNotBlank();
            assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ?", Long.class, tenant))
                    .isZero();
        } finally {
            reset(receitas);
        }
        // O administrador aceita o convite do sistema: as receitas padrão passam a existir, uma vez cada.
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        Long modelos = jdbc.queryForObject("select count(*) from receita where consultoria_id = ?", Long.class, tenant);
        assertThat(modelos).isEqualTo((long) SemanasPadrao.totalNaConsultoriaNova());
        assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ? and tipo = 'METODOLOGIA'",
                Long.class, tenant)).isEqualTo(1L);
        // Garantir de novo não duplica nem recria o que já existe.
        TenantContext.executarComo(tenant, () -> {
            receitas.garantirPadrao();
            return null;
        });
        assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ?", Long.class, tenant))
                .isEqualTo(modelos);
    }

    @Test
    void reemiteOConviteEOAnteriorDeixaDeValer() throws Exception {
        UUID contratacao = UUID.randomUUID();
        JsonNode resposta = provisionar(contratacao, ApiDeTeste.emailUnico("admin"));
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        String codigoAntigo = codigoDoConvite(resposta);

        JsonNode novo = central("POST", "/integracao/v1/instancias/" + tenant + "/convite-administrador", null, null, 201);
        String link = novo.path("link").asString();
        String codigoNovo = link.substring(link.indexOf('#') + 1);
        assertThat(codigoNovo).isNotEqualTo(codigoAntigo);

        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoAntigo, "senha", ApiDeTeste.SENHA), 404);
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoNovo, "senha", ApiDeTeste.SENHA), 200);
        // Já tem acesso: não há mais o que reemitir.
        assertThat(central("POST", "/integracao/v1/instancias/" + tenant + "/convite-administrador", null, null)
                .getResponse().getStatus()).isEqualTo(409);
    }

    // ---- convite do administrador por e-mail ----

    @Test
    void conviteDaConsultoriaNovaVaiPorEmailUmaVezSoEORespostaNaoMuda() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin-email");
        Map<String, Object> corpo = pedido(contratacao, email.toUpperCase(java.util.Locale.ROOT), slugUnico());
        JsonNode resposta = central("POST", "/integracao/v1/instancias", corpo, contratacao, 201);

        // Contrato v1 intacto: o link continua na primeira resposta e é o mesmo do e-mail.
        String link = resposta.path("administrador").path("convite").path("link").asString();
        assertThat(link).contains("/convite-equipe#");
        await().atMost(Duration.ofSeconds(15)).until(() -> !EmailDeTeste.para(email).isEmpty());
        var mensagem = EmailDeTeste.para(email).get(0);
        assertThat(mensagem.texto()).contains(link).doesNotContain("Admin Teste");
        // O convite do sistema segue com o nome da plataforma: nada de remetente da consultoria.
        assertThat(mensagem.nomeRemetente()).isNull();
        assertThat(mensagem.responderPara()).isNull();
        assertThat(mensagem.remetente()).isNull();

        // A Central repete o pedido (1 min, 5 min...): a repetição não manda outro e-mail.
        assertThat(central("POST", "/integracao/v1/instancias", corpo, contratacao).getResponse().getStatus()).isEqualTo(200);
        await().during(Duration.ofMillis(700)).atMost(Duration.ofSeconds(5))
                .until(() -> EmailDeTeste.para(email).size() == 1);

        // O código do e-mail aceita o convite.
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void adocaoDeConsultoriaExistenteNaoMandaConvitePorEmail() throws Exception {
        String email = ApiDeTeste.emailUnico("adocao-email");
        api.cadastrarTreinador(email);
        UUID contratacao = UUID.randomUUID();

        central("POST", "/integracao/v1/instancias", pedido(contratacao, email, slugUnico()), contratacao, 201);

        // A adoção leva a ATIVA: sai só o e-mail de boas-vindas (V215), nunca o convite.
        assertBoasVindas(email, 1);
        assertThat(EmailDeTeste.para(email)).hasSize(1);
    }

    @Test
    void reemissaoDoConviteVaiPorEmailComOLinkNovo() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("reemite-email");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).size() == 1);

        JsonNode novo = central("POST", "/integracao/v1/instancias/" + tenant + "/convite-administrador", null, null, 201);

        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).size() == 2);
        assertThat(EmailDeTeste.para(email).get(1).texto()).contains(novo.path("link").asString());
        assertThat(List.copyOf(novo.propertyNames())).containsExactlyInAnyOrder("link", "expiraEm");
    }

    @Test
    void falhaDoProvedorDeEmailNaoDesfazOProvisionamento() throws Exception {
        EmailDeTeste.FALHAR.set(true);
        try {
            UUID contratacao = UUID.randomUUID();
            String email = ApiDeTeste.emailUnico("falha-email");

            JsonNode resposta = provisionar(contratacao, email);

            assertThat(resposta.path("administrador").path("convite").path("link").asString()).contains("/convite-equipe#");
            assertThat(EmailDeTeste.para(email)).isEmpty();
            // Convite válido mesmo sem o e-mail: o administrador entra pelo link da resposta.
            api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        } finally {
            EmailDeTeste.FALHAR.set(false);
        }
    }

    @Test
    void instanciaDesconhecidaDa404() throws Exception {
        assertThat(central("GET", "/integracao/v1/instancias/" + UUID.randomUUID(), null, null).getResponse().getStatus())
                .isEqualTo(404);
    }

    // ---- consumo ----

    /** Consultoria com alunos, direitos e fotos (uma pasta só); devolve o id. Tamanhos fictícios, em bytes. */
    private UUID consultoriaComConsumo(int alunos, Map<String, Long> limites, List<String> funcionalidades,
                                       int... fotosLigadas) throws Exception {
        JsonNode login = api.novoTreinador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        UUID aluno = null;
        for (int i = 0; i < alunos; i++) {
            aluno = api.criarAluno(login, "Aluno Fictício Consumo " + i);
        }
        UUID pasta = UUID.randomUUID();
        jdbc.update("insert into pasta_plano(id,consultoria_id,aluno_id,titulo,inicio,fim) values (?,?,?,'Período fictício',?,?)",
                pasta, consultoria, aluno, java.time.LocalDate.of(2026, 11, 1), java.time.LocalDate.of(2026, 11, 28));
        for (int tamanho : fotosLigadas) {
            jdbc.update("insert into atualizacao_foto(id,consultoria_id,aluno_id,pasta_id,pergunta_id,tamanho) values (?,?,?,?,'fotos',?)",
                    UUID.randomUUID(), consultoria, aluno, pasta, tamanho);
        }
        // Pendente (sem pergunta) e removida não contam.
        jdbc.update("insert into atualizacao_foto(id,consultoria_id,aluno_id,pasta_id,tamanho) values (?,?,?,?,7000)",
                UUID.randomUUID(), consultoria, aluno, pasta);
        jdbc.update("insert into atualizacao_foto(id,consultoria_id,aluno_id,pasta_id,pergunta_id,tamanho,removida_em) "
                + "values (?,?,?,?,'fotos',9000,now())", UUID.randomUUID(), consultoria, aluno, pasta);
        contas.gravarDireitos(new DireitosLocais(consultoria, UUID.randomUUID(), 3, "ATIVA", true, null, null, "ficticio",
                "Plano Fictício", limites, funcionalidades, Instant.now().truncatedTo(ChronoUnit.MILLIS)));
        return consultoria;
    }

    @Test
    void consumoDevolveOFormatoExatoDoExemploSemVazarOutraConsultoria() throws Exception {
        UUID a = consultoriaComConsumo(2, Map.of("alunos_ativos", 5L, "membros_equipe", 1L),
                List.of("pdf", "MOBILIDADE", "CHECKIN", "fora-do-formato", "PDF"), 1500, 2500);
        // Outra consultoria com números diferentes: nada dela pode aparecer no consumo da primeira.
        UUID b = consultoriaComConsumo(3, Map.of("alunos_ativos", 100L), List.of("EQUIPE"), 123456);

        JsonNode exemplo = json.readTree(getClass().getResourceAsStream("/integracao/consumo-exemplo.json"));
        JsonNode resposta = central("GET", "/integracao/v1/instancias/" + a + "/consumo", null, null, 200);
        DireitosLocais d = contas.direitos(a).orElseThrow();
        assertThat(resposta.path("tenantId").asString()).isEqualTo(a.toString());
        assertThat(resposta.path("contratacaoId").asString()).isEqualTo(d.contratacaoId().toString());
        assertThat(Instant.parse(resposta.path("consumo").path("direitosConfirmadosEm").asString())).isEqualTo(d.confirmadoEm());
        assertThat(resposta.path("consumo").path("consultadoEm").isString()).isTrue();
        // Fora ids e horários, a resposta é o exemplo que a Central usa no teste dela (mesmas chaves, nulos inclusive).
        var normalizada = (tools.jackson.databind.node.ObjectNode) resposta.deepCopy();
        normalizada.put("tenantId", exemplo.path("tenantId").asString());
        normalizada.put("contratacaoId", exemplo.path("contratacaoId").asString());
        ((tools.jackson.databind.node.ObjectNode) normalizada.path("consumo"))
                .put("direitosConfirmadosEm", exemplo.path("consumo").path("direitosConfirmadosEm").asString())
                .put("consultadoEm", exemplo.path("consumo").path("consultadoEm").asString());
        assertThat(normalizada).isEqualTo(exemplo);

        JsonNode deB = central("GET", "/integracao/v1/instancias/" + b + "/consumo", null, null, 200);
        assertThat(deB.path("consumo").path("itens").get(0).path("usado").asLong()).isEqualTo(3);
        assertThat(deB.path("consumo").path("itens").get(2).path("usado").asLong()).isEqualTo(123456);
        assertThat(deB.path("funcionalidades").toString()).isEqualTo("[\"EQUIPE\"]");
    }

    @Test
    void consumoDeInstanciaDesconhecidaDa404ESemAssinaturaDa401() throws Exception {
        assertCodigo(central("GET", "/integracao/v1/instancias/" + UUID.randomUUID() + "/consumo", null, null),
                404, "INSTANCIA_NAO_ENCONTRADA");
        // Com a integração ligada o cadastro já grava a v0 do teste grátis, que a Central conhece e consome (idExterno = id da consultoria).
        JsonNode login = api.novoTreinador();
        UUID semDireitos = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        central("GET", "/integracao/v1/instancias/" + semDireitos + "/consumo", null, null, 200);
        // Consultoria que existe, mas sem linha de direitos (não veio da Central nem do teste grátis): 404. Tira-se a v0 do cadastro.
        jdbc.update("delete from direitos_locais where consultoria_id = ?", semDireitos);
        assertCodigo(central("GET", "/integracao/v1/instancias/" + semDireitos + "/consumo", null, null),
                404, "INSTANCIA_NAO_ENCONTRADA");

        String caminho = "/integracao/v1/instancias/" + semDireitos + "/consumo";
        String ts = agora();
        String nonce = UUID.randomUUID().toString();
        String assinatura = HmacAssinatura.assinar(BYTES_A, "GET", caminho, ts, nonce, new byte[0]);
        assertThat(executar("GET", caminho, new byte[0], null, ts, nonce, assinatura, null).getResponse().getStatus())
                .isEqualTo(401);
        assertCodigo(executar("GET", caminho, new byte[0], "entrada-a", ts, nonce, "v1=" + "0".repeat(64), null),
                401, "ASSINATURA_INVALIDA");
    }

    // ---- direitos ----

    @Test
    void direitosSoAplicamVersaoMaiorEVersaoMenorEIgnoradaSemConfirmar() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        String caminho = "/integracao/v1/instancias/" + tenant + "/direitos";

        JsonNode nova = central("PUT", caminho, direitos(contratacao, tenant, 3, "INADIMPLENTE", true), null, 200);
        assertThat(nova.path("aplicado").asBoolean()).isTrue();
        assertThat(nova.path("versaoAtual").asLong()).isEqualTo(3);

        jdbc.update("update direitos_locais set confirmado_em = now() - interval '2 hours' where consultoria_id = ?", tenant);
        JsonNode velha = central("PUT", caminho, direitos(contratacao, tenant, 2, "ATIVA", true), null, 200);
        assertThat(velha.path("aplicado").asBoolean()).isFalse();
        assertThat(velha.path("versaoAtual").asLong()).isEqualTo(3);
        assertThat(jdbc.queryForObject("select situacao from direitos_locais where consultoria_id = ?", String.class, tenant))
                .isEqualTo("INADIMPLENTE");
        assertThat(jdbc.queryForObject("select confirmado_em < now() - interval '1 hour' from direitos_locais "
                + "where consultoria_id = ?", Boolean.class, tenant)).isTrue();

        JsonNode mesma = central("PUT", caminho, direitos(contratacao, tenant, 3, "INADIMPLENTE", true), null, 200);
        assertThat(mesma.path("aplicado").asBoolean()).isFalse();
        assertThat(mesma.path("versaoAtual").asLong()).isEqualTo(3);
        assertThat(jdbc.queryForObject("select confirmado_em > now() - interval '1 minute' from direitos_locais "
                + "where consultoria_id = ?", Boolean.class, tenant)).isTrue();
    }

    @Test
    void direitosDeOutraContratacaoProdutoOuInstanciaSaoRecusados() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        String caminho = "/integracao/v1/instancias/" + tenant + "/direitos";

        assertThat(central("PUT", caminho, direitos(UUID.randomUUID(), tenant, 9, "ATIVA", true), null).getResponse().getStatus())
                .isEqualTo(409);
        Map<String, Object> outroProduto = direitos(contratacao, tenant, 9, "ATIVA", true);
        outroProduto.put("produto", "SERVIREA");
        assertThat(central("PUT", caminho, outroProduto, null).getResponse().getStatus()).isEqualTo(400);
        assertThat(central("PUT", "/integracao/v1/instancias/" + UUID.randomUUID() + "/direitos",
                direitos(contratacao, null, 9, "ATIVA", true), null).getResponse().getStatus()).isEqualTo(404);
        Map<String, Object> semPlano = direitos(contratacao, tenant, 9, "ATIVA", true);
        semPlano.remove("plano");
        assertThat(central("PUT", caminho, semPlano, null).getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void linhaLocalDeTesteSemContratacaoEAssumidaPeloPutEPelaAdocao() throws Exception {
        // PUT de direitos: a linha sem contratação (V156) é assumida mesmo com versão local maior; depois, outra contratação é 409.
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        String caminho = "/integracao/v1/instancias/" + tenant + "/direitos";
        jdbc.update("update direitos_locais set contratacao_id = null, versao = 50, situacao = 'TRIAL', "
                + "vigente_ate = current_date + 6 where consultoria_id = ?", tenant);
        assertThat(central("PUT", caminho, direitos(contratacao, tenant, 2, "ATIVA", true), null, 200).path("aplicado").asBoolean())
                .isTrue();
        assertThat(jdbc.queryForMap("select contratacao_id, versao, situacao from direitos_locais where consultoria_id = ?", tenant))
                .containsEntry("contratacao_id", contratacao).containsEntry("versao", 2L).containsEntry("situacao", "ATIVA");
        assertThat(central("PUT", caminho, direitos(UUID.randomUUID(), tenant, 9, "ATIVA", true), null).getResponse().getStatus())
                .isEqualTo(409);

        // Provisionamento por adoção: o fundador com a linha local de teste ganha a contratação, sem 409.
        String email = ApiDeTeste.emailUnico("teste");
        var login = api.cadastrarTreinador(email);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        // O cadastro com a integração ligada já gravou a v0 (sem contratação); só se confere que ela é a linha de teste.
        assertThat(jdbc.queryForMap("select contratacao_id, versao, situacao from direitos_locais where consultoria_id = ?", consultoria))
                .containsEntry("contratacao_id", null).containsEntry("versao", 0L).containsEntry("situacao", "TRIAL");
        UUID outra = UUID.randomUUID();
        JsonNode adocao = central("POST", "/integracao/v1/instancias", pedido(outra, email, slugUnico()), outra, 201);
        assertThat(adocao.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
        assertThat(jdbc.queryForObject("select contratacao_id from direitos_locais where consultoria_id = ?", UUID.class, consultoria))
                .isEqualTo(outra);
    }

    @Test
    void sincronizacaoAdotaALinhaSemContratacaoEDepoisSoAMesmaContratacaoGrava() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        jdbc.update("update direitos_locais set contratacao_id = null, versao = 50, situacao = 'TRIAL', "
                + "vigente_ate = current_date + 6 where consultoria_id = ?", tenant);
        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 1, "itens", List.of(
                direitos(contratacao, tenant, 2, "ATIVA", true)))));

        // A linha local sem contratação é adotada pela sincronização, qualquer que seja a versão local.
        assertThat(sincronizacao.executar().aplicados()).isEqualTo(1);
        assertThat(jdbc.queryForMap("select contratacao_id, versao, situacao from direitos_locais where consultoria_id = ?", tenant))
                .containsEntry("contratacao_id", contratacao).containsEntry("versao", 2L).containsEntry("situacao", "ATIVA");

        // Já vinculada: a gravação atômica recusa outra contratação mesmo com versão maior (corrida entre a conferência e o upsert).
        boolean gravou = contas.aplicarSeMaisNova(new DireitosLocais(tenant, UUID.randomUUID(), 99L, "BLOQUEADA", false, "x", null,
                "P", "Plano fictício", Map.of(), List.of(), Instant.now()));
        assertThat(gravou).isFalse();
        assertThat(jdbc.queryForMap("select contratacao_id, versao from direitos_locais where consultoria_id = ?", tenant))
                .containsEntry("contratacao_id", contratacao).containsEntry("versao", 2L);
        // A mesma contratação com versão maior continua gravando.
        assertThat(contas.aplicarSeMaisNova(new DireitosLocais(tenant, contratacao, 3L, "ATIVA", true, null, null,
                "P", "Plano fictício", Map.of(), List.of(), Instant.now()))).isTrue();
    }

    // ---- boas-vindas ao virar cliente (V215) ----

    private static List<br.com.plataforma.comum.auth.EnviadorDeEmail.Mensagem> boasVindas(String email) {
        return EmailDeTeste.para(email).stream().filter(m -> m.assunto().equals(BoasVindasClienteEmail.ASSUNTO)).toList();
    }

    private static void assertBoasVindas(String email, int quantas) {
        await().atMost(Duration.ofSeconds(15)).until(() -> boasVindas(email).size() >= quantas);
        await().during(Duration.ofMillis(700)).atMost(Duration.ofSeconds(5)).until(() -> boasVindas(email).size() == quantas);
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private boolean marcada(UUID consultoria) {
        return jdbc.queryForObject("select boas_vindas_cliente_em is not null from direitos_locais where consultoria_id = ?",
                Boolean.class, consultoria);
    }

    private void aplicar(UUID tenant, UUID contratacao, long versao, String situacao) throws Exception {
        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos",
                direitos(contratacao, tenant, versao, situacao, !"BLOQUEADA".equals(situacao)), null, 200);
    }

    @Test
    void quemJaEraClienteEEstavaBloqueadoAntesDaMarcaNaoRecebeBoasVindas() throws Exception {
        String email = ApiDeTeste.emailUnico("antigo-bloqueado");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(email));
        UUID contratacao = UUID.randomUUID();

        aplicar(tenant, contratacao, 1, "BLOQUEADA");
        jdbc.update("update direitos_locais set boas_vindas_cliente_em = null where consultoria_id = ?", tenant);
        aplicar(tenant, contratacao, 2, "ATIVA");

        assertBoasVindas(email, 0);
        assertThat(marcada(tenant)).isTrue();
    }

    @Test
    void testeQueViraAtivaRecebeAsBoasVindasUmaVezSoESemTocarEmOutraConsultoria() throws Exception {
        String email = ApiDeTeste.emailUnico("cliente");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(email));
        String emailDeFora = ApiDeTeste.emailUnico("outra");
        UUID outra = consultoriaDe(api.cadastrarTreinador(emailDeFora));
        UUID contratacao = UUID.randomUUID();

        aplicar(tenant, contratacao, 1, "TRIAL");
        assertThat(marcada(tenant)).isFalse();
        aplicar(tenant, contratacao, 2, "ATIVA");
        assertBoasVindas(email, 1);
        var mensagem = boasVindas(email).get(0);
        String consultoria = jdbc.queryForObject("select nome from consultoria where id = ?", String.class, tenant);
        assertThat(mensagem.texto()).contains(consultoria, "Profissional", BoasVindasClienteEmail.BOTAO, "/treinador");
        assertThat(mensagem.html()).contains(BoasVindasClienteEmail.BOTAO, "/treinador", "#F2050B");
        assertThat(mensagem.responderPara()).isEqualTo("contato@overtraining.app");

        // Mesma versão, troca de plano e ida e volta de BLOQUEADA: nada de segundo e-mail.
        aplicar(tenant, contratacao, 2, "ATIVA");
        aplicar(tenant, contratacao, 3, "ATIVA");
        aplicar(tenant, contratacao, 4, "BLOQUEADA");
        aplicar(tenant, contratacao, 5, "ATIVA");
        assertBoasVindas(email, 1);
        assertThat(marcada(outra)).isFalse();
        assertThat(boasVindas(emailDeFora)).isEmpty();
    }

    @Test
    void webhookESincronizacaoAoMesmoTempoMandamUmEmailSo() throws Exception {
        String email = ApiDeTeste.emailUnico("corrida");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(email));
        UUID contratacao = UUID.randomUUID();
        aplicar(tenant, contratacao, 1, "TRIAL");
        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 1, "itens", List.of(
                direitos(contratacao, tenant, 2, "ATIVA", true)))));

        var sincronia = java.util.concurrent.CompletableFuture.runAsync(sincronizacao::executar);
        aplicar(tenant, contratacao, 2, "ATIVA");
        sincronia.join();

        assertBoasVindas(email, 1);
    }

    @Test
    void adocaoDaContaExistenteMandaAsBoasVindasUmaVez() throws Exception {
        String email = ApiDeTeste.emailUnico("adotada");
        api.cadastrarTreinador(email);
        UUID contratacao = UUID.randomUUID();
        Map<String, Object> corpo = pedido(contratacao, email, slugUnico());

        central("POST", "/integracao/v1/instancias", corpo, contratacao, 201);
        central("POST", "/integracao/v1/instancias", corpo, contratacao, 200);

        assertBoasVindas(email, 1);
    }

    @Test
    void semAdministradorAtivoNaoMarcaNemEnvia() throws Exception {
        String email = ApiDeTeste.emailUnico("convidado");
        UUID convidada = UUID.fromString(provisionar(UUID.randomUUID(), email).path("tenantId").asString());
        assertThat(marcada(convidada)).isFalse();

        String emailInativo = ApiDeTeste.emailUnico("inativo");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(emailInativo));
        jdbc.update("update usuario set ativo = false where consultoria_id = ?", tenant);
        aplicar(tenant, UUID.randomUUID(), 1, "ATIVA");

        assertThat(marcada(tenant)).isFalse();
        assertBoasVindas(emailInativo, 0);
        assertBoasVindas(email, 0);
    }

    @Test
    void quemJaEraAtivaAntesDaMarcaNaoRecebeNemNaVoltaDoBloqueio() throws Exception {
        String email = ApiDeTeste.emailUnico("antiga");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(email));
        UUID contratacao = UUID.randomUUID();
        jdbc.update("update direitos_locais set contratacao_id = ?, versao = 1, situacao = 'ATIVA' where consultoria_id = ?",
                contratacao, tenant);

        aplicar(tenant, contratacao, 1, "ATIVA");
        aplicar(tenant, contratacao, 2, "ATIVA");
        aplicar(tenant, contratacao, 3, "BLOQUEADA");
        aplicar(tenant, contratacao, 4, "ATIVA");

        assertBoasVindas(email, 0);
    }

    @Test
    void falhaDoProvedorNaoDesfazOsDireitosDoNovoCliente() throws Exception {
        String email = ApiDeTeste.emailUnico("falha-boas-vindas");
        UUID tenant = consultoriaDe(api.cadastrarTreinador(email));
        EmailDeTeste.FALHAR.set(true);
        try {
            aplicar(tenant, UUID.randomUUID(), 1, "ATIVA");
            assertBoasVindas(email, 0);
        } finally {
            EmailDeTeste.FALHAR.set(false);
        }
        assertThat(marcada(tenant)).isTrue();
        assertThat(contas.direitos(tenant)).get().extracting(DireitosLocais::situacao).isEqualTo("ATIVA");
    }

    // ---- bloqueio de acesso ----

    @Test
    void consultoriaSuspensaNaoEntraNemContinuaNaSessao() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        JsonNode login = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        api.get("/eu", login, 200);

        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", direitos(contratacao, tenant, 2, "BLOQUEADA", false),
                null, 200);

        api.get("/eu", login, 401);
        JsonNode recusado = api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 403);
        assertThat(recusado.path("codigo").asString()).isEqualTo("ACESSO_BLOQUEADO");
        assertThat(recusado.path("message").asString()).contains("suspenso");

        // Reativada pela Central: volta sem tocar em nada local.
        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", direitos(contratacao, tenant, 3, "ATIVA", true),
                null, 200);
        api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);
    }

    /** Contrato 6.7.1: no atraso o Administrador entra e só alcança o que paga; a equipe fica fora e ninguém lê o código. */
    @Test
    void assinaturaEmAtrasoOAdministradorSoAlcancaOQuePaga() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        JsonNode admin = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        String emailMembro = ApiDeTeste.emailUnico("membro");
        JsonNode membro = entrarPorConviteDeEquipe(admin, emailMembro, perfilDe(admin, "Assistente"));
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Aluno Fictício Atraso"));

        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", emAtraso(contratacao, tenant, 2), null, 200);

        assertThat(api.get("/eu", admin, 200).path("bloqueio").path("motivo").asString()).isEqualTo("ATRASO_PAGAMENTO");
        api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);
        CENTRAL.minhaConta.set("{}");
        CENTRAL.link.set("não é json");
        CENTRAL.statusTransparente.set(409);
        String cobranca = "/minha-conta/cobrancas/" + UUID.randomUUID();
        api.get("/minha-conta", admin, 200);
        api.get("/minha-conta/consumo", admin, 200);
        // Passam da trava (quem responde é a rota, com o erro armado na Central de mentira).
        api.post(cobranca + "/pagar", admin, Map.of(), 502);
        api.post(cobranca + "/asaas/pix", admin, Map.of(), 409);
        api.get(cobranca + "/situacao", admin, 502);
        api.get("/termos", admin, 200);
        for (JsonNode recusada : List.of(api.get("/alunos", admin, 403), api.get("/minha-conta/planos", admin, 403),
                api.get("/minha-conta/resumo", admin, 403),
                api.post("/enderecos/cep/consultar", admin, Map.of("cep", "85810-000"), 403),
                api.post("/minha-conta/assinatura", admin, Map.of("planoCodigo", "PRO", "periodicidade", "MENSAL"), 403))) {
            assertThat(recusada.path("codigo").asString()).isEqualTo("ACESSO_BLOQUEADO");
            assertThat(recusada.path("fieldErrors").path(0).path("field").asString()).isEqualTo("ATRASO_PAGAMENTO");
            assertThat(recusada.path("message").asString()).contains("atraso").doesNotContain("ATRASO_");
        }
        // Equipe e aluno não recebem o código: cobrança é assunto do Administrador.
        api.get("/eu", membro, 401);
        JsonNode membroRecusado = api.post("/auth/login", null, Map.of("email", emailMembro, "senha", ApiDeTeste.SENHA), 403);
        assertThat(membroRecusado.path("message").asString()).contains("administrador").doesNotContain("ATRASO_");
        assertThat(membroRecusado.path("fieldErrors").isEmpty()).isTrue();
        api.get("/aluno/painel", aluno, 401);
        JsonNode alunoRecusado = api.post("/auth/login", null,
                Map.of("email", aluno.path("usuario").path("email").asString(), "senha", ApiDeTeste.SENHA), 403);
        assertThat(alunoRecusado.path("message").asString()).contains("treinador").doesNotContain("ATRASO_");
        assertThat(alunoRecusado.path("fieldErrors").isEmpty()).isTrue();
        CENTRAL.statusTransparente.set(200);
    }

    /** Pagou e o webhook falhou: a Minha conta vem ATIVA da Central, e a API sincroniza na hora em vez de esperar 8 h. */
    @Test
    void minhaContaAtivaComAApiBloqueadaSincroniza() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        JsonNode admin = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", emAtraso(contratacao, tenant, 2), null, 200);
        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 1, "itens",
                List.of(direitos(contratacao, tenant, 3, "ATIVA", true)))));
        CENTRAL.minhaConta.set("{\"contratacao\":{\"diaVencimento\":10,\"situacaoComercial\":\"ATIVA\"}}");

        api.get("/minha-conta", admin, 200);

        assertThat(api.get("/eu", admin, 200).has("bloqueio")).isFalse();
        api.get("/alunos", admin, 200);
    }

    /** A Central segue ATIVA e a API bloqueada: recarregar a Minha conta não vira uma sincronização a cada pedido. */
    @Test
    void minhaContaNaoSincronizaDeNovoAntesDeUmMinuto() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        JsonNode admin = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", emAtraso(contratacao, tenant, 2), null, 200);
        CENTRAL.direitos.set("{\"itens\":[],\"total\":0}");
        CENTRAL.minhaConta.set("{\"contratacao\":{\"diaVencimento\":10,\"situacaoComercial\":\"ATIVA\"}}");
        api.get("/minha-conta", admin, 200);

        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 1, "itens",
                List.of(direitos(contratacao, tenant, 3, "ATIVA", true)))));
        api.get("/minha-conta", admin, 200);

        assertThat(api.get("/eu", admin, 200).has("bloqueio")).isTrue();
    }

    private static Map<String, Object> emAtraso(UUID contratacao, UUID tenant, long versao) {
        Map<String, Object> d = direitos(contratacao, tenant, versao, "BLOQUEADA", false);
        d.put("motivoBloqueio", "ATRASO_PAGAMENTO");
        return d;
    }

    @Test
    void semConfirmacaoAlemDaToleranciaBloqueiaESincronizacaoReabre() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("admin");
        JsonNode resposta = provisionar(contratacao, email);
        UUID tenant = UUID.fromString(resposta.path("tenantId").asString());
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);

        jdbc.update("update direitos_locais set confirmado_em = ? where consultoria_id = ?",
                Timestamp.from(Instant.now().minus(73, ChronoUnit.HOURS)), tenant);
        JsonNode recusado = api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 403);
        assertThat(recusado.path("message").asString()).contains("confirmar o plano");

        // A Central volta e confirma a mesma versão: o acesso reabre.
        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 1, "itens",
                List.of(direitos(contratacao, tenant, 1, "ATIVA", true)))));
        var resumo = sincronizacao.executar();
        assertThat(resumo.completa()).isTrue();
        assertThat(resumo.confirmados()).isEqualTo(1);
        api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void consultoriaSemLinhaDeDireitosNuncaEBloqueada() throws Exception {
        api.get("/eu", api.novoTreinador(), 200);
    }

    // ---- sincronização ----

    @Test
    void sincronizacaoAplicaVersaoMaiorAssinaAChamadaEIgnoraDesconhecidos() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        CENTRAL.direitos.set(json.writeValueAsString(Map.of("total", 2, "itens", List.of(
                direitos(contratacao, tenant, 5, "ATIVA", true),
                direitos(UUID.randomUUID(), UUID.randomUUID(), 1, "ATIVA", true)))));

        var resumo = sincronizacao.executar();

        assertThat(resumo.completa()).isTrue();
        assertThat(resumo.aplicados()).isEqualTo(1);
        assertThat(resumo.ignorados()).isEqualTo(1);
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoCaminho.get()).isEqualTo("/integracao/v1/produtos/TREINOS/direitos?pagina=0&tamanho=100");
        assertThat(jdbc.queryForObject("select versao from direitos_locais where consultoria_id = ?", Long.class, tenant))
                .isEqualTo(5);
        assertThat(sincronizacao.pendente()).isFalse();
    }

    @Test
    void sincronizacaoQueFalhaFicaPendenteENaoAlteraNada() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin")).path("tenantId").asString());
        CENTRAL.direitos.set("isto não é json");

        var resumo = sincronizacao.executar();

        assertThat(resumo.completa()).isFalse();
        assertThat(sincronizacao.pendente()).isTrue();
        assertThat(jdbc.queryForObject("select versao from direitos_locais where consultoria_id = ?", Long.class, tenant))
                .isEqualTo(1);
        CENTRAL.direitos.set("{\"itens\":[],\"total\":0}");
        assertThat(sincronizacao.executar().completa()).isTrue();
        assertThat(sincronizacao.pendente()).isFalse();
    }

    @Test
    void sincronizacaoComFormatoForaDoContratoNaoContaComoSucesso() throws Exception {
        CENTRAL.direitos.set("{\"content\":[],\"totalElements\":0}");
        assertThat(sincronizacao.executar().completa()).isFalse();
        assertThat(sincronizacao.pendente()).isTrue();
        CENTRAL.direitos.set("{\"itens\":[],\"total\":0}");
        assertThat(sincronizacao.executar().completa()).isTrue();
    }

    // ---- Minha conta ----

    // ---- adoção só do fundador (docs/planos/adocao-so-do-fundador.md) ----

    private UUID perfilDe(JsonNode login, String nome) throws Exception {
        return api.get("/perfis", login, 200).valueStream().filter(p -> nome.equals(p.path("nome").asString()))
                .map(p -> UUID.fromString(p.path("id").asString())).findFirst().orElseThrow();
    }

    /** Convite de equipe: o aceite cria a conta com a senha de quem aceita e não prova o e-mail. Devolve o login do membro. */
    private JsonNode entrarPorConviteDeEquipe(JsonNode quemConvida, String email, UUID perfil) throws Exception {
        String codigo = api.post("/usuarios/convites", quemConvida, Map.of("nome", "Membro Teste", "email", email, "perfilId", perfil), 200)
                .path("codigo").asString();
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA), 200);
    }

    private void assertRecusadoSemRastro(String email, String codigo) throws Exception {
        UUID contratacao = UUID.randomUUID();
        String slug = slugUnico();
        assertCodigo(central("POST", "/integracao/v1/instancias", pedido(contratacao, email, slug), contratacao), 422, codigo);
        assertThat(jdbc.queryForObject("select count(*) from consultoria where slug = ?", Long.class, slug)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from integracao_operacao where idempotency_key = ?::uuid", Long.class,
                contratacao.toString())).isZero();
    }

    @Test
    void conviteDeEquipePromovidoAAdministradorENaoFundadorNaoLevaAConsultoriaDeQuemContrata() throws Exception {
        // Achado 2 da revisão: convida com o perfil P, promove a Administrador e apaga P (o convite usado some junto).
        var atacante = api.novoTreinador();
        String vitima = ApiDeTeste.emailUnico("vitima");
        UUID p = UUID.fromString(api.post("/perfis", atacante,
                Map.of("nome", "Perfil descartável", "permissoes", java.util.Set.of("ALUNO_LER")), 200).path("id").asString());
        var membro = entrarPorConviteDeEquipe(atacante, vitima, p);
        api.put("/usuarios/" + membro.path("usuario").path("id").asString(), atacante,
                Map.of("nome", "Membro Teste", "perfilId", perfilDe(atacante, "Administrador"), "ativo", true), 200);
        api.delete("/perfis/" + p, atacante, 204);
        assertThat(jdbc.queryForObject("select count(*) from usuario_convite where lower(email) = ?", Long.class, vitima)).isZero();

        assertRecusadoSemRastro(vitima, "ADMINISTRADOR_INVALIDO");
    }

    @Test
    void administradorQueEntrouPorConviteDeEquipeNaoEAdotado() throws Exception {
        var fundador = api.novoTreinador();
        String membro = ApiDeTeste.emailUnico("membro");
        entrarPorConviteDeEquipe(fundador, membro, perfilDe(fundador, "Administrador"));
        assertRecusadoSemRastro(membro, "ADMINISTRADOR_INVALIDO");
    }

    @Test
    void fundadorDesativadoNaoPassaAOMembroPromovido() throws Exception {
        // O critério conta os desativados (sem "and o.ativo"): senão o atacante se desativa e a vítima vira a mais antiga ativa.
        var atacante = api.novoTreinador();
        String vitima = ApiDeTeste.emailUnico("vitima");
        var membro = entrarPorConviteDeEquipe(atacante, vitima, perfilDe(atacante, "Administrador"));
        api.put("/usuarios/" + atacante.path("usuario").path("id").asString(), membro,
                Map.of("nome", "Treinador Teste", "perfilId", perfilDe(membro, "Administrador"), "ativo", false), 200);
        assertThat(jdbc.queryForObject("select ativo from usuario where id = ?::uuid", Boolean.class,
                atacante.path("usuario").path("id").asString())).isFalse();

        assertRecusadoSemRastro(vitima, "ADMINISTRADOR_INVALIDO");
    }

    @Test
    void fundadorPorConviteDoProvisionamentoEAdotadoQuandoAOperacaoNaoEstaGravada() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String email = ApiDeTeste.emailUnico("sistema");
        JsonNode resposta = provisionar(contratacao, email);
        api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
        jdbc.update("delete from integracao_operacao where idempotency_key = ?::uuid", contratacao.toString());

        JsonNode deNovo = central("POST", "/integracao/v1/instancias", pedido(contratacao, email, slugUnico()), contratacao, 201);
        assertThat(deNovo.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
        assertThat(deNovo.path("tenantId").asString()).isEqualTo(resposta.path("tenantId").asString());
    }

    @Test
    void fundadorContinuaAdotadoComMembrosConvidadosEEmailGravadoEmCaixaAlta() throws Exception {
        var login = api.novoTreinador();
        String email = login.path("usuario").path("email").asString();
        entrarPorConviteDeEquipe(login, ApiDeTeste.emailUnico("outro"), perfilDe(login, "Administrador"));
        api.post("/usuarios/convites", login, Map.of("nome", "Pendente", "email", ApiDeTeste.emailUnico("pendente"),
                "perfilId", perfilDe(login, "Administrador")), 200);
        jdbc.update("update usuario set email = upper(email) where id = ?::uuid", login.path("usuario").path("id").asString());

        UUID contratacao = UUID.randomUUID();
        JsonNode resposta = central("POST", "/integracao/v1/instancias", pedido(contratacao, email, slugUnico()), contratacao, 201);
        assertThat(resposta.path("administrador").path("situacao").asString()).isEqualTo("VINCULADO");
    }

    @Test
    void naoFundadorEmConsultoriaJaVinculadaContinuaDando409() throws Exception {
        var fundador = api.novoTreinador();
        String membro = ApiDeTeste.emailUnico("membro");
        entrarPorConviteDeEquipe(fundador, membro, perfilDe(fundador, "Administrador"));
        UUID a = UUID.randomUUID();
        central("POST", "/integracao/v1/instancias", pedido(a, fundador.path("usuario").path("email").asString(), slugUnico()), a, 201);

        UUID b = UUID.randomUUID();
        assertCodigo(central("POST", "/integracao/v1/instancias", pedido(b, membro, slugUnico()), b), 409, "CONSULTORIA_JA_VINCULADA");
    }

    @Test
    void repeticaoDeOperacaoGravadaDevolve200MesmoQueOAdministradorJaNaoSejaFundador() throws Exception {
        var fundador = api.novoTreinador();
        entrarPorConviteDeEquipe(fundador, ApiDeTeste.emailUnico("mais-novo"), perfilDe(fundador, "Administrador"));
        UUID contratacao = UUID.randomUUID();
        Map<String, Object> corpo = pedido(contratacao, fundador.path("usuario").path("email").asString(), slugUnico());
        JsonNode primeira = central("POST", "/integracao/v1/instancias", corpo, contratacao, 201);
        // Só para o teste: faz o dono da operação deixar de ser o treinador mais antigo.
        jdbc.update("update usuario set criado_em = now() + interval '1 day' where id = ?::uuid", fundador.path("usuario").path("id").asString());

        MvcResult repetida = central("POST", "/integracao/v1/instancias", corpo, contratacao);
        assertThat(repetida.getResponse().getStatus()).isEqualTo(200);
        assertThat(json.readTree(repetida.getResponse().getContentAsString()).path("tenantId").asString())
                .isEqualTo(primeira.path("tenantId").asString());
    }

    private JsonNode loginDoAdministrador() throws Exception {
        JsonNode resposta = provisionar(UUID.randomUUID(), ApiDeTeste.emailUnico("admin"));
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigoDoConvite(resposta), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void minhaContaVemDaCentralComAssinaturaEIdDaConsultoria() throws Exception {
        JsonNode login = loginDoAdministrador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        CENTRAL.minhaConta.set("""
                {"cliente":{"nome":"Cliente Real","documento":"12.345.678/0001-90",
                  "endereco":{"logradouro":"Rua A","numero":"1","complemento":null,"bairro":"Centro","cidade":"Curitiba","uf":"PR","cep":"80000-000"},
                  "contatos":[{"nome":"Fulana","email":"f@exemplo.com","telefone":"(41) 99999-0000","principal":true}]},
                 "contratacao":{"planoNome":"Profissional","periodicidade":"MENSAL","valor":199.90,"diaVencimento":10,
                  "inicio":"2026-01-10","vigenteAte":null,"situacaoComercial":"ATIVA","nomeInstancia":"Consultoria X",
                  "adicionais":[{"nome":"Aluno extra","quantidade":5}]},
                 "cobrancas":[],"campoFuturo":"x"}""");

        JsonNode conta = api.get("/minha-conta", login, 200);

        assertThat(conta.path("previa").asBoolean()).isFalse();
        assertThat(conta.path("cliente").path("nome").asString()).isEqualTo("Cliente Real");
        assertThat(conta.path("cliente").path("contatos")).hasSize(1);
        assertThat(conta.path("contratacao").path("adicionais").path(0).path("nome").asString()).isEqualTo("Aluno extra");
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoCaminho.get())
                .isEqualTo("/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/minha-conta");
    }

    @Test
    void minhaContaChamaACentralSemSegurarConexaoDoBanco() throws Exception {
        JsonNode login = loginDoAdministrador();
        var pool = dataSource.unwrap(HikariDataSource.class).getHikariPoolMXBean();
        CENTRAL.minhaConta.set("{}");
        CENTRAL.sonda.set(pool::getActiveConnections);
        // Uma transação aberta na requisição dá 1 em todas as chamadas; um agendador (limpeza de nonces) pode dar 1 por acaso.
        int menor = Integer.MAX_VALUE;
        try {
            for (int i = 0; i < 3; i++) {
                CENTRAL.sondaNaChamada.set(null);
                api.get("/minha-conta", login, 200);
                menor = Math.min(menor, CENTRAL.sondaNaChamada.get());
            }
        } finally {
            CENTRAL.sonda.set(() -> null);
        }
        assertThat(menor).as("conexões em uso durante o HTTP à Central").isZero();
    }

    @Test
    void minhaContaInexistenteVira404ECentralComErroVira502() throws Exception {
        JsonNode login = loginDoAdministrador();
        CENTRAL.statusMinhaConta.set(404);
        assertThat(api.get("/minha-conta", login, 404).path("codigo").asString()).isEqualTo("CONTA_NAO_ENCONTRADA");

        CENTRAL.statusMinhaConta.set(500);
        assertThat(api.get("/minha-conta", login, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");

        CENTRAL.statusMinhaConta.set(200);
        CENTRAL.minhaConta.set("não é json");
        assertThat(api.get("/minha-conta", login, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");
    }

    @Test
    void pagarPedeOLinkAssinadoNaCentralESoAceitaOsCheckoutsConhecidos() throws Exception {
        JsonNode login = loginDoAdministrador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        UUID cobranca = UUID.randomUUID();
        String rota = "/minha-conta/cobrancas/" + cobranca + "/pagar";
        String url = "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=teste";
        CENTRAL.statusLink.set(200);
        CENTRAL.link.set("{\"url\":\"" + url + "\"}");

        assertThat(api.post(rota, login, null, 200).path("url").asString()).isEqualTo(url);
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoMetodo.get()).isEqualTo("POST");
        assertThat(CENTRAL.ultimoCaminho.get()).isEqualTo(
                "/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/cobrancas/" + cobranca + "/link-de-pagamento");

        String infinitePay = "https://checkout.infinitepay.com.br/loja/abc123";
        CENTRAL.link.set("{\"url\":\"" + infinitePay + "\"}");
        assertThat(api.post(rota, login, null, 200).path("url").asString()).isEqualTo(infinitePay);

        CENTRAL.link.set("{\"url\":\"https://outro-site.example/pagar\"}");
        assertThat(api.post(rota, login, null, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");

        CENTRAL.statusLink.set(404);
        api.post(rota, login, null, 404);
        CENTRAL.statusLink.set(409);
        assertThat(api.post(rota, login, null, 409).path("codigo").asString()).isEqualTo("COBRANCA_NAO_ABERTA");
        CENTRAL.statusLink.set(503);
        assertThat(api.post(rota, login, null, 503).path("codigo").asString()).isEqualTo("PAGAMENTO_INDISPONIVEL");
        CENTRAL.statusLink.set(500);
        assertThat(api.post(rota, login, null, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");
    }

    @Test
    void direitosComPoliticaSplitEAbatimentoAtomicoComHmac() throws Exception {
        UUID contratacao = UUID.randomUUID();
        UUID tenant = UUID.fromString(provisionar(contratacao, ApiDeTeste.emailUnico("admin-split")).path("tenantId").asString());
        UUID cobrancaCentralId = UUID.randomUUID();

        // Provisionado sem politicaSplit (v1) -> ISENTO
        DireitosLocais inicial = contas.direitos(tenant).orElseThrow();
        assertThat(inicial.splitModo()).isEqualTo("ISENTO");
        assertThat(inicial.splitPercentualBps()).isZero();
        assertThat(inicial.saldoAbaterCentavos()).isZero();

        // Webhook com politicaSplit ABATER_MENSALIDADE
        Map<String, Object> comSplit = direitos(contratacao, tenant, 2, "ATIVA", true);
        comSplit.put("politicaSplit", Map.of(
                "modo", "ABATER_MENSALIDADE",
                "percentualBps", 1000,
                "metaMensalCentavos", 19990,
                "abatidoMesCentavos", 5000,
                "restanteAbaterCentavos", 14990,
                "cobrancaCentralId", cobrancaCentralId));
        central("PUT", "/integracao/v1/instancias/" + tenant + "/direitos", comSplit, null, 200);

        DireitosLocais atualizado = contas.direitos(tenant).orElseThrow();
        assertThat(atualizado.splitModo()).isEqualTo("ABATER_MENSALIDADE");
        assertThat(atualizado.splitPercentualBps()).isEqualTo(1000);
        assertThat(atualizado.metaMensalCentavos()).isEqualTo(19990L);
        assertThat(atualizado.saldoAbaterCentavos()).isEqualTo(14990L);
        assertThat(atualizado.cobrancaCentralId()).isEqualTo(cobrancaCentralId);

        // Abatimento via AbatimentoSplitCentralService -> POST JSON assinado + redução atômica
        CENTRAL.statusAbatimento.set(200);
        UUID cobrancaAlunoId = UUID.randomUUID();
        boolean enviado = abatimentoSplit.registrarAbatimento(
                tenant, "pay_asaas_001", cobrancaAlunoId, 4990L, Instant.parse("2026-11-24T15:00:00Z"));
        assertThat(enviado).isTrue();
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoMetodo.get()).isEqualTo("POST");
        assertThat(CENTRAL.ultimoContentType.get()).isEqualTo("application/json");
        assertThat(CENTRAL.ultimoCaminho.get())
                .isEqualTo("/integracao/v1/produtos/TREINOS/instancias/" + tenant + "/abatimentos-split");
        JsonNode enviadoJson = json.readTree(CENTRAL.ultimoCorpo.get());
        assertThat(enviadoJson.path("asaasPaymentId").asString()).isEqualTo("pay_asaas_001");
        assertThat(enviadoJson.path("cobrancaAlunoId").asString()).isEqualTo(cobrancaAlunoId.toString());
        assertThat(enviadoJson.path("valorAbatidoCentavos").asLong()).isEqualTo(4990L);
        assertThat(contas.direitos(tenant).orElseThrow().saldoAbaterCentavos()).isEqualTo(10000L);

        // Redução maior que o saldo nunca fica negativa (GREATEST(0, ...))
        contas.reduzirSaldoAbater(tenant, 999999L);
        assertThat(contas.direitos(tenant).orElseThrow().saldoAbaterCentavos()).isZero();
    }

    @Test
    void minhaContaTransparentePixESituacaoAssinadosComHmac() throws Exception {
        JsonNode login = loginDoAdministrador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        UUID cobranca = UUID.randomUUID();

        // Minha conta com provedorAtivo e politicaSplit
        CENTRAL.minhaConta.set("""
                {"cliente":{"nome":"Cliente Asaas","documento":"12.345.678/0001-90","endereco":null,"contatos":[]},
                 "contratacao":{"planoNome":"Pro","periodicidade":"MENSAL","valor":199.90,"diaVencimento":10,
                  "inicio":"2026-01-10","vigenteAte":null,"situacaoComercial":"ATIVA","nomeInstancia":"X","adicionais":[]},
                 "cobrancas":[],
                 "provedorAtivo":"ASAAS",
                 "politicaSplit":{"modo":"ABATER_MENSALIDADE","percentualBps":1000,"metaMensalCentavos":19990,"abatidoMesCentavos":5000,"restanteAbaterCentavos":14990,"cobrancaCentralId":null}}""");
        JsonNode conta = api.get("/minha-conta", login, 200);
        assertThat(conta.path("provedorAtivo").asString()).isEqualTo("ASAAS");
        assertThat(conta.path("politicaSplit").path("modo").asString()).isEqualTo("ABATER_MENSALIDADE");
        assertThat(conta.path("politicaSplit").path("restanteAbaterCentavos").asLong()).isEqualTo(14990L);

        // Pix transparente
        CENTRAL.statusTransparente.set(200);
        CENTRAL.respostaTransparente.set("""
                {"cobrancaId":"%s","idExterno":"pay_pix_1","valorCentavos":19990,
                 "qrCodeBase64":"iVBORw0KGgo=","codigoCopiaECola":"00020126...","expiraEm":"2026-11-25T00:00:00Z"}"""
                .formatted(cobranca));
        JsonNode pix = api.post("/minha-conta/cobrancas/" + cobranca + "/asaas/pix", login,
                Map.of("cpfCnpj", "12345678909"), 200);
        assertThat(pix.path("idExterno").asString()).isEqualTo("pay_pix_1");
        assertThat(pix.path("codigoCopiaECola").asString()).isEqualTo("00020126...");
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoContentType.get()).isEqualTo("application/json");
        assertThat(CENTRAL.ultimoCaminho.get()).isEqualTo(
                "/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/cobrancas/" + cobranca + "/asaas/pix");
        assertThat(json.readTree(CENTRAL.ultimoCorpo.get()).path("cpfCnpj").asString()).isEqualTo("12345678909");

        // Cartão não passa pelo app: a rota não existe mais (cartão é pela página do Asaas, no link externo)
        api.post("/minha-conta/cobrancas/" + cobranca + "/asaas/cartao", login, Map.of("cpfCnpj", "12345678909"), 404);

        // Situação da cobrança
        CENTRAL.respostaTransparente.set("""
                {"cobrancaId":"%s","situacao":"PAGA","pagoEm":"2026-11-24T16:00:00Z"}""".formatted(cobranca));
        JsonNode situacao = api.get("/minha-conta/cobrancas/" + cobranca + "/situacao", login, 200);
        assertThat(situacao.path("situacao").asString()).isEqualTo("PAGA");
        assertThat(CENTRAL.assinaturaValida.get()).isTrue();
        assertThat(CENTRAL.ultimoMetodo.get()).isEqualTo("GET");
        assertThat(CENTRAL.ultimoCaminho.get()).isEqualTo(
                "/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/cobrancas/" + cobranca + "/situacao");
    }
}
