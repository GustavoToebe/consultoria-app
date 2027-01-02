package br.com.treinos.api.integracao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.security.SessaoDeSuporte;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.web.servlet.HandlerMapping;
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
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * Código de suporte da Central (contrato v1, 5.4) e relatório de erros de servidor (6.2), contra uma Central de mentira que
 * confere a assinatura de saída. O limite da troca é baixo aqui: cada teste sai de um IP próprio.
 */
@AutoConfigureMockMvc
@org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.bloqueio-ativo=true",
        "treinos.integracao.chaves-entrada=entrada-s:" + SuporteDaCentralIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-s",
        "treinos.integracao.chave-saida-segredo=" + SuporteDaCentralIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS",
        "treinos.app-url=https://overtraining.app",
        "treinos.limites.suporte-ip=3"
})
class SuporteDaCentralIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA = "RERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERERE";
    static final String SEGREDO_SAIDA = "RUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVF";
    private static final byte[] BYTES_ENTRADA = Base64.getDecoder().decode(SEGREDO_ENTRADA);
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);

    /** Central de mentira: guarda cada pedido assinado que chega e responde o que o teste armou. */
    static final class CentralFalsa {
        record Pedido(String metodo, String caminho, String corpo, boolean assinaturaValida) { }

        final HttpServer servidor;
        final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
        final AtomicInteger statusDosErros = new AtomicInteger(202);
        final AtomicInteger statusMinhaConta = new AtomicInteger(200);

        CentralFalsa() {
            try {
                servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            servidor.createContext("/", troca -> {
                byte[] corpoReq = troca.getRequestBody().readAllBytes();
                String caminho = troca.getRequestURI().getRawPath();
                var h = troca.getRequestHeaders();
                String esperada = HmacAssinatura.assinar(BYTES_SAIDA, troca.getRequestMethod(), caminho,
                        h.getFirst(IntegracaoFiltro.TIMESTAMP), h.getFirst(IntegracaoFiltro.NONCE), corpoReq);
                boolean valida = "saida-s".equals(h.getFirst(IntegracaoFiltro.CHAVE)) && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                pedidos.add(new Pedido(troca.getRequestMethod(), caminho, new String(corpoReq, StandardCharsets.UTF_8), valida));
                int codigo = caminho.endsWith("/erros") ? statusDosErros.get()
                        : caminho.contains("/minha-conta") ? statusMinhaConta.get() : 200;
                byte[] bytes = (caminho.endsWith("/erros") ? "{\"recebidos\":0,\"gravados\":0}"
                        : caminho.contains("/direitos") ? "{\"itens\":[],\"total\":0}" : "{}").getBytes(StandardCharsets.UTF_8);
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

        List<Pedido> erros() {
            return pedidos.stream().filter(p -> p.caminho().endsWith("/erros")).toList();
        }
    }

    static final CentralFalsa CENTRAL = new CentralFalsa();

    @DynamicPropertySource
    static void propriedadesDaCentral(DynamicPropertyRegistry registry) {
        registry.add("treinos.integracao.central-url", CENTRAL::url);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RelatorioDeErros relatorio;
    @Autowired private SuporteRepositorio suportes;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        CENTRAL.statusDosErros.set(202);
        CENTRAL.statusMinhaConta.set(200);
    }

    // ---- apoio ----

    private MvcResult central(String metodo, String caminho, Object corpo, UUID idempotencia, byte[] segredo) throws Exception {
        byte[] bytes = corpo == null ? new byte[0] : json.writeValueAsString(corpo).getBytes(StandardCharsets.UTF_8);
        String ts = Long.toString(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        MockHttpServletRequestBuilder req = MockMvcRequestBuilders.request(HttpMethod.valueOf(metodo), caminho)
                .header(IntegracaoFiltro.CHAVE, "entrada-s").header(IntegracaoFiltro.TIMESTAMP, ts).header(IntegracaoFiltro.NONCE, nonce)
                .header(IntegracaoFiltro.ASSINATURA, HmacAssinatura.assinar(segredo, metodo, caminho, ts, nonce, bytes));
        if (idempotencia != null) {
            req.header("Idempotency-Key", idempotencia.toString());
        }
        if (bytes.length > 0) {
            req.contentType(MediaType.APPLICATION_JSON).content(bytes);
        }
        return mvc.perform(req).andReturn();
    }

    private JsonNode central(String metodo, String caminho, Object corpo, UUID idempotencia, int esperado) throws Exception {
        MvcResult r = central(metodo, caminho, corpo, idempotencia, BYTES_ENTRADA);
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    /** Consultoria vinda da Central (com linha em direitos_locais) e o login do administrador. */
    private record Instancia(UUID tenant, UUID contratacao, JsonNode admin) { }

    private Instancia provisionar() throws Exception {
        UUID contratacao = UUID.randomUUID();
        String slug = "s" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("contratacaoId", contratacao);
        corpo.put("clienteId", UUID.randomUUID());
        corpo.put("instancia", Map.of("nome", "Consultoria " + slug, "slug", slug));
        corpo.put("administrador", Map.of("nome", "Admin Fictício", "email", ApiDeTeste.emailUnico("admin")));
        corpo.put("direitos", direitos(contratacao, null, 1, true));
        JsonNode resposta = central("POST", "/integracao/v1/instancias", corpo, contratacao, 201);
        String link = resposta.path("administrador").path("convite").path("link").asString();
        JsonNode admin = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", link.substring(link.indexOf('#') + 1), "senha", ApiDeTeste.SENHA), 200);
        return new Instancia(UUID.fromString(resposta.path("tenantId").asString()), contratacao, admin);
    }

    private static Map<String, Object> direitos(UUID contratacao, UUID tenant, long versao, boolean liberado) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("contratacaoId", contratacao);
        d.put("produto", "TREINOS");
        d.put("tenantId", tenant);
        d.put("versao", versao);
        d.put("situacao", liberado ? "ATIVA" : "BLOQUEADA");
        d.put("acessoLiberado", liberado);
        d.put("motivoBloqueio", liberado ? null : "Inadimplência");
        d.put("plano", Map.of("codigo", "pro", "nome", "Profissional"));
        d.put("limites", Map.of());
        d.put("funcionalidades", List.of());
        return d;
    }

    private static Map<String, Object> pedidoDeSuporte(String motivo) {
        return Map.of("operador", Map.of("id", UUID.randomUUID().toString(), "nome", "Operadora Fictícia", "email", "operadora@central.test"),
                "motivo", motivo);
    }

    private JsonNode pedirCodigo(UUID tenant) throws Exception {
        return central("POST", "/integracao/v1/instancias/" + tenant + "/suporte", pedidoDeSuporte("Cliente pediu ajuda com a agenda"), null, 201);
    }

    private static String codigo(JsonNode resposta) {
        return resposta.path("codigo").asString();
    }

    private MvcResult trocar(String codigo, String ip) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post("/auth/suporte/trocar").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo))).with(r -> {
                    r.setRemoteAddr(ip);
                    return r;
                })).andReturn();
    }

    private JsonNode trocar(String codigo, String ip, int esperado) throws Exception {
        MvcResult r = trocar(codigo, ip);
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return json.readTree(texto);
    }

    private static String ipUnico() {
        UUID u = UUID.randomUUID();
        return "10." + (u.getMostSignificantBits() & 0xff) + "." + ((u.getMostSignificantBits() >> 8) & 0xff) + "."
                + ((u.getLeastSignificantBits() & 0xfe) + 1);
    }

    /** Id do usuário técnico "Suporte da Central" da consultoria (V149). */
    private UUID tecnico(UUID tenant) {
        return jdbc.queryForObject("select id from usuario where consultoria_id = ? and tecnico", UUID.class, tenant);
    }

    /** Como {@link #status}, com o caminho exatamente como vai (sem o MockMvc recodificar o {@code %}). */
    private int statusCru(String metodo, String caminho, JsonNode login) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(metodo), java.net.URI.create(caminho))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus();
    }

    private int status(String metodo, String caminho, JsonNode login) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.request(HttpMethod.valueOf(metodo), caminho)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus();
    }

    // ---- código de suporte (5.4) ----

    @Test
    void emiteCodigoDeUsoUnicoComLinkNoFragmentoESoOHashNoBanco() throws Exception {
        Instancia i = provisionar();
        JsonNode resposta = pedirCodigo(i.tenant());

        String codigo = codigo(resposta);
        assertThat(resposta.path("urlAcesso").asString()).isEqualTo("https://overtraining.app/suporte#codigo=" + codigo);
        Instant expira = Instant.parse(resposta.path("expiraEm").asString());
        assertThat(expira).isBetween(Instant.now().plusSeconds(60), Instant.now().plusSeconds(121));
        Map<String, Object> linha = jdbc.queryForMap("select hash_codigo, operador_nome, operador_email, motivo, usado_em "
                + "from suporte_codigo where consultoria_id = ?", i.tenant());
        assertThat(linha.get("hash_codigo")).isNotEqualTo(codigo);
        assertThat(linha.get("operador_nome")).isEqualTo("Operadora Fictícia");
        assertThat(linha.get("motivo")).isEqualTo("Cliente pediu ajuda com a agenda");
        assertThat(linha.get("usado_em")).isNull();

        String ip = ipUnico();
        JsonNode sessao = trocar(codigo, ip, 200);
        assertThat(sessao.has("refreshToken")).isFalse();
        assertThat(sessao.path("expiresIn").asLong()).isEqualTo(SessaoDeSuporte.VALIDADE.toSeconds());
        assertThat(sessao.path("usuario").path("nome").asString()).isEqualTo("Suporte — Operadora Fictícia");
        assertThat(sessao.path("usuario").path("id").asString()).isEqualTo(tecnico(i.tenant()).toString());
        // Operador e motivo ficam só no banco: o token (legível, vai em todo Authorization) não os carrega.
        String claims = new String(Base64.getUrlDecoder().decode(sessao.path("accessToken").asString().split("\\.")[1]), StandardCharsets.UTF_8);
        assertThat(claims).doesNotContain("Operadora").doesNotContain("agenda").doesNotContain("operadora@central.test");
        // Uso único: a segunda troca (mesmo código) é recusada.
        assertThat(trocar(codigo, ip, 404).path("codigo").asString()).isEqualTo("NAO_ENCONTRADO");
    }

    @Test
    void trocaNaoDeixaCookieNemRefreshEOTokenNaoRenova() throws Exception {
        Instancia i = provisionar();
        MvcResult r = trocar(codigo(pedirCodigo(i.tenant())), ipUnico());
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        assertThat(r.getResponse().getHeaders(HttpHeaders.SET_COOKIE)).noneMatch(c -> c.startsWith("TREINOS_REFRESH"));
        assertThat(r.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        // Não há refresh: nem no corpo nem em cookie; o access de suporte também não serve de refresh.
        JsonNode sessao = json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(sessao.path("refreshToken").isNull() || sessao.path("refreshToken").isMissingNode()).isTrue();
        assertThat(sessao.path("expiresIn").asInt()).isEqualTo(1800);
        api.post("/auth/refresh", null, Map.of("refreshToken", sessao.path("accessToken").asString()), 400);
    }

    @Test
    void codigoVencidoOuDesconhecidoDaOMesmo404() throws Exception {
        Instancia i = provisionar();
        String codigo = codigo(pedirCodigo(i.tenant()));
        jdbc.update("update suporte_codigo set expira_em = now() - interval '1 second' where consultoria_id = ?", i.tenant());
        String ip = ipUnico();
        assertThat(trocar(codigo, ip, 404).path("message").asString()).contains("vencido");
        trocar("nao-existe-" + UUID.randomUUID(), ip, 404);
    }

    @Test
    void sessaoVenceDepoisDaValidadeMesmoComOTokenNaMao() throws Exception {
        Instancia i = provisionar();
        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        api.get("/eu", sessao, 200);
        jdbc.update("update suporte_codigo set usado_em = now() - ? * interval '1 second' where consultoria_id = ?",
                SessaoDeSuporte.VALIDADE.toSeconds() + 1, i.tenant());
        api.get("/eu", sessao, 401);
    }

    @Test
    void limitePorIpNaTroca() throws Exception {
        String ip = ipUnico();
        for (int n = 0; n < 3; n++) {
            trocar("errado-" + n, ip, 404);
        }
        MvcResult r = trocar("errado-4", ip);
        assertThat(r.getResponse().getStatus()).isEqualTo(429);
        assertThat(r.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
        // Outro IP não é afetado.
        trocar("errado-5", ipUnico(), 404);
    }

    @Test
    void instanciaInexistenteOuForaDaCentralDa404EPedidoIncompletoDa400() throws Exception {
        MvcResult r = central("POST", "/integracao/v1/instancias/" + UUID.randomUUID() + "/suporte", pedidoDeSuporte("x"), null, BYTES_ENTRADA);
        assertThat(r.getResponse().getStatus()).isEqualTo(404);
        assertThat(json.readTree(r.getResponse().getContentAsString()).path("codigo").asString()).isEqualTo("INSTANCIA_NAO_ENCONTRADA");
        // Consultoria sem direitos_locais não é instância da Central. O cadastro com a integração ligada grava a v0 do teste grátis
        // (a Central conhece essa instância), então ela é tirada aqui.
        JsonNode treinador = api.novoTreinador();
        UUID propria = UUID.fromString(api.get("/eu", treinador, 200).path("marca").path("id").asString());
        jdbc.update("delete from direitos_locais where consultoria_id = ?", propria);
        assertThat(central("POST", "/integracao/v1/instancias/" + propria + "/suporte", pedidoDeSuporte("x"), null, BYTES_ENTRADA)
                .getResponse().getStatus()).isEqualTo(404);
        Instancia i = provisionar();
        central("POST", "/integracao/v1/instancias/" + i.tenant() + "/suporte", Map.of("motivo", "sem operador"), null, 400);
        central("POST", "/integracao/v1/instancias/" + i.tenant() + "/suporte",
                Map.of("operador", Map.of("nome", "Op", "email", "nao-e-email"), "motivo", "x"), null, 400);
    }

    @Test
    void assinaturaInvalidaDa401ESemIntegracaoNaoHaRotaPorJwt() throws Exception {
        Instancia i = provisionar();
        byte[] outro = Base64.getDecoder().decode(SEGREDO_SAIDA);
        MvcResult r = central("POST", "/integracao/v1/instancias/" + i.tenant() + "/suporte", pedidoDeSuporte("x"), null, outro);
        assertThat(r.getResponse().getStatus()).isEqualTo(401);
        assertThat(json.readTree(r.getResponse().getContentAsString()).path("codigo").asString()).isEqualTo("ASSINATURA_INVALIDA");
        assertThat(status("POST", "/integracao/v1/instancias/" + i.tenant() + "/suporte", i.admin())).isEqualTo(401);
        assertThat(jdbc.queryForObject("select count(*) from suporte_codigo where consultoria_id = ?", Long.class, i.tenant())).isZero();
    }

    // ---- sessão de suporte ----

    @Test
    void sessaoTemOAcessoDoDonoSoNaConsultoriaDoCodigoEEscreveComAuditoria() throws Exception {
        Instancia i = provisionar();
        UUID aluno = api.criarAluno(i.admin(), "Aluno Fictício");
        Instancia outra = provisionar();
        UUID alunoDeOutra = api.criarAluno(outra.admin(), "Aluno de Outra");
        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);

        JsonNode eu = api.get("/eu", sessao, 200);
        JsonNode doDono = api.get("/eu", i.admin(), 200);
        assertThat(eu.path("suporte").path("operadorNome").asString()).isEqualTo("Operadora Fictícia");
        assertThat(eu.path("marca").path("id").asString()).isEqualTo(i.tenant().toString());
        assertThat(eu.path("usuario").path("id").asString()).isEqualTo(tecnico(i.tenant()).toString());
        // As permissões e as funcionalidades são as do dono (perfil Administrador da consultoria), não uma lista à parte.
        assertThat(eu.path("perfil").path("acessoTotal").asBoolean()).isTrue();
        assertThat(eu.path("permissoes")).extracting(JsonNode::asString)
                .containsExactlyInAnyOrderElementsOf(java.util.stream.StreamSupport.stream(doDono.path("permissoes").spliterator(), false)
                        .map(JsonNode::asString).toList());
        assertThat(doDono.has("funcionalidadesDoPlano")).isTrue();
        assertThat(eu.path("funcionalidadesDoPlano")).isEqualTo(doDono.path("funcionalidadesDoPlano"));

        api.get("/alunos/" + aluno, sessao, 200);
        // Outra consultoria: 404, como para qualquer treinador, na leitura e na escrita.
        api.get("/alunos/" + alunoDeOutra, sessao, 404);
        api.put("/alunos/" + alunoDeOutra, sessao, Map.of("nome", "Invasão"), 404);

        // Escreve como o dono; a ação vai para a auditoria com a sessão e o operador.
        UUID criado = api.criarAluno(sessao, "Aluno do Suporte");
        Map<String, Object> evento = jdbc.queryForMap("select usuario_id, suporte_id from auditoria where consultoria_id = ? "
                + "and acao = 'ALUNO_CRIADO' and entidade_id = ?", i.tenant(), criado);
        assertThat(evento.get("usuario_id")).isEqualTo(tecnico(i.tenant()));
        assertThat(evento.get("suporte_id")).isEqualTo(jdbc.queryForObject(
                "select id from suporte_codigo where consultoria_id = ?", UUID.class, i.tenant()));
        JsonNode itens = api.get("/auditoria?acao=ALUNO_CRIADO", i.admin(), 200).path("itens");
        assertThat(java.util.stream.StreamSupport.stream(itens.spliterator(), false)
                .filter(e -> e.path("entidadeId").asString().equals(criado.toString())).map(e -> e.path("nomeUsuario").asString()))
                .containsExactly("Suporte — Operadora Fictícia (operadora@central.test)");
        // O aluno criado em suporte vai a um treinador de verdade, nunca ao técnico.
        assertThat(jdbc.queryForObject("select responsavel_id from aluno where id = ?", UUID.class, criado))
                .isEqualTo(UUID.fromString(i.admin().path("usuario").path("id").asString()));

        // A conta do técnico, as sessões e a fatura com a Central não se mexem pelo suporte.
        for (String[] rota : List.of(new String[]{"PUT", "/eu"}, new String[]{"PUT", "/eu/senha"}, new String[]{"PUT", "/eu/modo-do-editor"},
                new String[]{"POST", "/eu/senha/codigo"}, new String[]{"POST", "/eu/mfa/preparar"}, new String[]{"PUT", "/eu/push-token"},
                new String[]{"POST", "/termos/aceite"}, new String[]{"POST", "/minha-conta/cobrancas/" + UUID.randomUUID() + "/pagar"},
                new String[]{"POST", "/minha-conta/cobrancas/" + UUID.randomUUID() + "/asaas/pix"},
                new String[]{"POST", "/minha-conta/assinatura"},
                new String[]{"POST", "/minha-conta/aviso-do-teste"},
                // Equipe: nada de convite, membro ou perfil (senão o operador criaria um Administrador permanente para si).
                new String[]{"POST", "/agenda/google/autorizacao"}, new String[]{"POST", "/usuarios/convites"}, new String[]{"PUT", "/usuarios/" + i.admin().path("usuario").path("id").asString()},
                new String[]{"POST", "/perfis"},
                // Tarefas: lista pessoal, sem auditoria própria.
                new String[]{"POST", "/tarefas"}, new String[]{"PUT", "/tarefas/" + UUID.randomUUID()},
                new String[]{"POST", "/tarefas/" + UUID.randomUUID() + "/concluir"},
                new String[]{"POST", "/tarefas/" + UUID.randomUUID() + "/reabrir"},
                // Sensíveis, barrados até decisão (SessaoDeSuporte.SENSIVEIS): um de cada grupo.
                new String[]{"PUT", "/financeiro/formas-de-recebimento"}, new String[]{"PUT", "/financeiro/overtraining-pay"},
                new String[]{"PUT", "/financeiro/recebimento-online"}, new String[]{"PUT", "/financeiro/kiwify"},
                new String[]{"POST", "/financeiro/contas"}, new String[]{"PUT", "/financeiro/contas/" + UUID.randomUUID()},
                new String[]{"POST", "/financeiro/contas/" + UUID.randomUUID() + "/dados"},
                new String[]{"DELETE", "/financeiro/contas/" + UUID.randomUUID()},
                new String[]{"POST", "/financeiro/contas/" + UUID.randomUUID() + "/arquivar"},
                new String[]{"PUT", "/whatsapp/conexao"}, new String[]{"PUT", "/whatsapp/conversas/conexao"},
                new String[]{"DELETE", "/whatsapp/conversas/conexao"}, new String[]{"PUT", "/alunos/" + aluno + "/acesso"},
                new String[]{"PUT", "/alunos/" + aluno + "/acesso/email"}, new String[]{"POST", "/alunos/" + aluno + "/convite"},
                new String[]{"POST", "/alunos/lote/convites"}, new String[]{"POST", "/alunos/lote/acesso/liberar"})) {
            assertThat(status(rota[0], rota[1], sessao)).as(rota[1]).isEqualTo(403);
        }
        // Conversa do WhatsApp o suporte nem lê.
        for (String rota : List.of("/whatsapp/conversas", "/whatsapp/conversas/contadores",
                "/whatsapp/conversas/" + UUID.randomUUID() + "/mensagens")) {
            assertThat(status("GET", rota, sessao)).as(rota).isEqualTo(403);
        }
        // "Onde cai cada recebimento" não é criar nem editar conta: segue aberto ao suporte.
        assertThat(status("PUT", "/financeiro/contas/padroes", sessao)).isNotEqualTo(403);
        assertThat(CENTRAL.pedidos).noneMatch(p -> p.caminho().endsWith("/assinatura"));
        assertThat(status("POST", "/auth/logout", sessao)).isNotEqualTo(500);

        // Caminho codificado chega ao mesmo controller (o Spring MVC decodifica) e a barreira o casa do mesmo jeito.
        assertThat(statusCru("PUT", "/%65u/modo-do-editor", i.admin())).isEqualTo(statusCru("PUT", "/eu/modo-do-editor", i.admin()));
        assertThat(statusCru("PUT", "/%65u/push-token", sessao)).isEqualTo(403);
        assertThat(statusCru("POST", "/usuarios/%63onvites", sessao)).isEqualTo(403);

        // O suporte nunca libera acesso de aluno: o e-mail posto no cadastro (aluno ativo, sem conta) fica salvo, sem usuário.
        long versao = api.get("/alunos/" + aluno, sessao, 200).path("versao").asLong();
        api.put("/alunos/" + aluno, sessao, Map.of("nome", "Aluno Fictício", "versao", versao, "email", "aluno.suporte@exemplo.test"), 200);
        assertThat(jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, aluno)).isNull();
        assertThat(jdbc.queryForObject("select count(*) from usuario where consultoria_id = ? and lower(email) = 'aluno.suporte@exemplo.test'",
                Long.class, i.tenant())).isZero();
        UUID comEmail = UUID.fromString(api.post("/alunos", sessao, Map.of("nome", "Aluno Com E-mail", "email", "novo.suporte@exemplo.test"), 200)
                .path("id").asString());
        assertThat(jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, comEmail)).isNull();

        // O técnico nunca é responsável, nem escolhido pelo id.
        api.post("/alunos", i.admin(), Map.of("nome", "Aluno Escolhido", "responsavelId", tecnico(i.tenant())), 404);

        // Toda escrita do suporte fica na auditoria com método, rota pelo modelo e status, sem corpo nem ids.
        assertThat(jdbc.queryForList("select resumo from auditoria where consultoria_id = ? and acao = 'SUPORTE_ESCRITA' and suporte_id is not null",
                String.class, i.tenant())).contains("POST /alunos → 200", "PUT /alunos/{id} → 404").noneMatch(r -> r.contains(aluno.toString()));
    }

    @Test
    void usuarioTecnicoEUmSoNaoApareceNaEquipeNemContaENaoEntraPorLogin() throws Exception {
        Instancia i = provisionar();
        trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        UUID tecnico = tecnico(i.tenant());
        // Duas trocas seguidas reutilizam o mesmo usuário técnico.
        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        assertThat(jdbc.queryForObject("select count(*) from usuario where consultoria_id = ? and tecnico", Long.class, i.tenant())).isEqualTo(1);
        assertThat(sessao.path("usuario").path("id").asString()).isEqualTo(tecnico.toString());
        Map<String, Object> linha = jdbc.queryForMap("select email, senha_hash, papel from usuario where id = ?", tecnico);
        assertThat(linha.get("senha_hash")).isNull();
        assertThat((String) linha.get("email")).endsWith(".invalid");

        // Fora da equipe, dos responsáveis, dos filtros da auditoria e do perfil Administrador (dono e suporte veem o mesmo).
        for (JsonNode quem : List.of(i.admin(), sessao)) {
            assertThat(api.get("/usuarios", quem, 200).toString()).doesNotContain(tecnico.toString()).doesNotContain("Suporte da Central");
            assertThat(api.get("/responsaveis", quem, 200).toString()).doesNotContain(tecnico.toString());
            assertThat(api.get("/auditoria/pessoas", quem, 200).toString()).doesNotContain(tecnico.toString());
            JsonNode perfis = api.get("/perfis", quem, 200);
            JsonNode administrador = java.util.stream.StreamSupport.stream(perfis.spliterator(), false)
                    .filter(p -> p.path("acessoTotal").asBoolean()).findFirst().orElseThrow();
            assertThat(administrador.path("usuarios").asLong()).isEqualTo(1);
        }
        // Nem como membro: alterar, desativar ou trocar o perfil dele dá 404.
        String administrador = java.util.stream.StreamSupport.stream(api.get("/perfis", i.admin(), 200).spliterator(), false)
                .filter(p -> p.path("acessoTotal").asBoolean()).findFirst().orElseThrow().path("id").asString();
        api.put("/usuarios/" + tecnico, i.admin(), Map.of("nome", "Outro", "perfilId", administrador, "ativo", false), 404);
        // Contagem de membros para o limite da instância (o que a Central lê na conciliação): só o administrador.
        JsonNode consulta = central("GET", "/integracao/v1/instancias/" + i.tenant(), null, null, 200);
        assertThat(consulta.toString()).contains("\"" + br.com.treinos.api.conta.RecursosDoApp.LIMITE_MEMBROS_EQUIPE + "\":1");

        // Não entra por login, código por e-mail nem redefinição de senha.
        String email = (String) linha.get("email");
        mvc.perform(MockMvcRequestBuilders.post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(api.corpoLogin(email, ApiDeTeste.SENHA)).with(r -> { r.setRemoteAddr(ipUnico()); return r; }))
                .andExpect(r -> assertThat(r.getResponse().getStatus()).isEqualTo(401));
        int otp = mvc.perform(MockMvcRequestBuilders.post("/auth/otp/solicitar").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email))).with(r -> { r.setRemoteAddr(ipUnico()); return r; }))
                .andReturn().getResponse().getStatus();
        assertThat(otp).isNotEqualTo(202).isLessThan(500);
        assertThat(mvc.perform(MockMvcRequestBuilders.post("/auth/esqueci-senha").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email))).with(r -> { r.setRemoteAddr(ipUnico()); return r; }))
                .andReturn().getResponse().getStatus()).isLessThan(500);
        assertThat(jdbc.queryForObject("select count(*) from codigo_login_email where usuario_id = ?", Long.class, tecnico)).isZero();
    }

    @Test
    void telasDoTreinadorNaoDao5xxNaSessaoDeSuporte() throws Exception {
        Instancia i = provisionar();
        UUID aluno = api.criarAluno(i.admin(), "Aluno Fictício");
        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        List<String> caminhos = List.of("/eu", "/consultoria", "/painel?meus=false&dias=7", "/alunos", "/alunos/" + aluno,
                "/usuarios", "/perfis", "/permissoes/catalogo", "/responsaveis", "/auditoria", "/auditoria/pessoas",
                "/eu/preferencias-de-push", "/eu/mfa", "/termos", "/minha-conta", "/numeros", "/pastas-modelos", "/agenda/agendas",
                "/inscricoes/configuracao", "/regras-de-atencao", "/reengajamento/configuracao", "/vitrine/itens");
        for (String caminho : caminhos) {
            assertThat(status("GET", caminho, sessao)).as(caminho).isLessThan(500);
        }
        // Com o acesso do dono, o que o Início pede abre inteiro (nada de 403 para o suporte).
        for (String caminho : List.of("/eu", "/consultoria", "/painel?meus=false&dias=7", "/alunos", "/inscricoes", "/inscricoes/contagens",
                "/atualizacoes/contagens", "/usuarios", "/auditoria", "/numeros", "/minha-conta/resumo")) {
            assertThat(status("GET", caminho, sessao)).as(caminho).isEqualTo(200);
        }
    }

    @Test
    void auditoriaRegistraEntradaESaidaComOperadorEMotivoESairEncerra(org.springframework.boot.test.system.CapturedOutput saida) throws Exception {
        Instancia i = provisionar();
        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);

        assertThat(status("POST", "/auth/suporte/sair", sessao)).isEqualTo(204);
        api.get("/eu", sessao, 401);
        // O "Sair" do suporte não serve para usuário comum.
        assertThat(status("POST", "/auth/suporte/sair", i.admin())).isEqualTo(403);

        JsonNode itens = api.get("/auditoria?acao=SUPORTE_INICIADO&acao=SUPORTE_ENCERRADO", i.admin(), 200).path("itens");
        assertThat(itens).hasSize(2);
        for (JsonNode item : itens) {
            assertThat(item.path("nomeUsuario").asString()).isEqualTo("Suporte — Operadora Fictícia (operadora@central.test)");
        }
        JsonNode entrada = java.util.stream.StreamSupport.stream(itens.spliterator(), false)
                .filter(e -> e.path("acao").asString().equals("SUPORTE_INICIADO")).findFirst().orElseThrow();
        assertThat(entrada.path("resumo").asString()).endsWith("Motivo: Cliente pediu ajuda com a agenda");
        // O motivo não fica gravado no resumo (só na linha do código) e o evento não é "Sistema".
        assertThat(jdbc.queryForList("select resumo from auditoria where consultoria_id = ? and acao like 'SUPORTE_%'", String.class, i.tenant()))
                .noneMatch(r -> r.contains("agenda"));
        assertThat(api.get("/auditoria?usuarioId=sistema&acao=SUPORTE_INICIADO", i.admin(), 200).path("itens")).isEmpty();
        // Motivo e e-mail do operador nunca vão ao log da API (só as linhas do log; o MockMvc do teste imprime o pedido).
        assertThat(saida.getAll().lines().filter(l -> l.contains("--- [treinos-api]")))
                .isNotEmpty().noneMatch(l -> l.contains("Cliente pediu ajuda") || l.contains("operadora@central.test"));
    }

    @Test
    void retencaoApagaCodigoNuncaTrocadoESessaoAntigaSemEventoNaAuditoria() throws Exception {
        Instancia i = provisionar();
        String naoUsado = codigo(pedirCodigo(i.tenant()));
        jdbc.update("update suporte_codigo set expira_em = now() - interval '1 second' where consultoria_id = ?", i.tenant());
        trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        jdbc.update("update suporte_codigo set criado_em = now() - interval '2 years' where consultoria_id = ? and usado_em is not null", i.tenant());
        Instant umAno = Instant.now().minus(365, ChronoUnit.DAYS);

        suportes.limpar(umAno);
        // O nunca trocado saiu; a sessão antiga fica enquanto a auditoria a cita.
        assertThat(jdbc.queryForObject("select count(*) from suporte_codigo where hash_codigo = ?", Long.class,
                br.com.treinos.api.security.OpaqueTokenGenerator.hash(naoUsado))).isZero();
        assertThat(jdbc.queryForObject("select count(*) from suporte_codigo where consultoria_id = ?", Long.class, i.tenant())).isEqualTo(1);
        jdbc.update("delete from auditoria where consultoria_id = ? and suporte_id is not null", i.tenant());
        suportes.limpar(umAno);
        assertThat(jdbc.queryForObject("select count(*) from suporte_codigo where consultoria_id = ?", Long.class, i.tenant())).isZero();
    }

    @Test
    void instanciaBloqueadaAceitaSuporte() throws Exception {
        Instancia i = provisionar();
        central("PUT", "/integracao/v1/instancias/" + i.tenant() + "/direitos", direitos(i.contratacao(), i.tenant(), 2, false), null, 200);
        jdbc.update("update direitos_locais set confirmado_em = ? where consultoria_id = ?",
                Timestamp.from(Instant.now().minus(73, ChronoUnit.HOURS)), i.tenant());
        api.get("/eu", i.admin(), 401);

        JsonNode sessao = trocar(codigo(pedirCodigo(i.tenant())), ipUnico(), 200);
        api.get("/eu", sessao, 200);
        api.get("/alunos", sessao, 200);
    }

    // ---- relatório de erros (6.2) ----

    @Test
    void erro5xxVaiAoRelatorioSemDadoPessoalE4xxNao() throws Exception {
        Instancia i = provisionar();
        CENTRAL.statusMinhaConta.set(500);
        // 502 CENTRAL_INDISPONIVEL: a Minha conta falha na Central de mentira.
        assertThat(status("GET", "/minha-conta", i.admin())).isEqualTo(502);
        // 404 (aluno de mentira) é engano de quem pediu: não vai.
        assertThat(status("GET", "/alunos/" + UUID.randomUUID(), i.admin())).isEqualTo(404);
        relatorio.enviar();

        await().atMost(Duration.ofSeconds(10)).until(() -> CENTRAL.erros().stream().anyMatch(p -> p.corpo().contains(i.tenant().toString())));
        var lote = CENTRAL.erros().stream().filter(p -> p.corpo().contains(i.tenant().toString())).findFirst().orElseThrow();
        assertThat(lote.assinaturaValida()).isTrue();
        assertThat(lote.caminho()).isEqualTo("/integracao/v1/produtos/TREINOS/erros");
        JsonNode erros = json.readTree(lote.corpo()).path("erros");
        List<JsonNode> daInstancia = java.util.stream.StreamSupport.stream(erros.spliterator(), false)
                .filter(e -> e.path("tenantId").asString().equals(i.tenant().toString())).toList();
        assertThat(daInstancia).hasSize(1);
        JsonNode erro = daInstancia.get(0);
        assertThat(erro.path("status").asInt()).isEqualTo(502);
        assertThat(erro.path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");
        // Erro previsto vai só com o código: a mensagem pode repetir texto de provedor.
        assertThat(erro.path("mensagem").isNull() || erro.path("mensagem").isMissingNode()).isTrue();
        assertThat(erro.path("rota").asString()).isEqualTo("/minha-conta");
        assertThat(erro.path("metodo").asString()).isEqualTo("GET");
        assertThat(erro.path("usuarioId").asString()).isEqualTo(i.admin().path("usuario").path("id").asString());
        assertThat(erro.path("id").asString()).isNotBlank();
        // Nada de e-mail ou nome de quem estava na requisição.
        assertThat(lote.corpo()).doesNotContain("@").doesNotContain("Admin Fictício");
    }

    @Test
    void erroInesperadoVaiSoComOTipoERotaPeloModelo() {
        MockHttpServletRequest pedido = new MockHttpServletRequest("GET", "/alunos/" + UUID.randomUUID() + "?busca=Maria");
        pedido.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/alunos/{id}");
        var erro = CapturaDeErrosDeServidor.erro(pedido, 500, new IllegalStateException("valor 82,5 kg de maria@exemplo.test"));
        assertThat(erro.mensagem()).isEqualTo("Erro inesperado (IllegalStateException)");
        assertThat(erro.rota()).isEqualTo("/alunos/{id}");
        assertThat(erro.codigo()).isNull();
    }

    @Test
    void falhaNoEnvioNaoPropagaNemVoltaParaAFila() {
        CENTRAL.statusDosErros.set(500);
        relatorio.registrar(new RelatorioDeErros.Erro(UUID.randomUUID(), Instant.now(), null, null, "GET", "/x", 503, null, null, null));
        relatorio.registrar(new RelatorioDeErros.Erro(UUID.randomUUID(), Instant.now(), null, null, "GET", "/x", 404, null, null, null));
        relatorio.enviar();
        assertThat(relatorio.naFila()).isZero();
    }
}
