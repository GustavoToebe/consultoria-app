package br.com.treinos.api.integracao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.web.Fuso;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Assinatura pelo app (contrato 6.7): {@code GET /minha-conta/planos} e {@code POST /minha-conta/assinatura} contra uma Central
 * de mentira que confere o HMAC. A instância vem da sessão, a {@code Idempotency-Key} passa sem mudança, o documento nunca volta
 * em resposta, erro ou auditoria, e as duas rotas valem para o Administrador no teste encerrado.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.conta.contratar-e-pagar-no-app=true",
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-p:" + AssinaturaPeloAppIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-p",
        "treinos.integracao.chave-saida-segredo=" + AssinaturaPeloAppIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS"
})
class AssinaturaPeloAppIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA = "UFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQ";
    static final String SEGREDO_SAIDA = "U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NT";
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);
    private static final String DOCUMENTO = "123.456.789-09";

    /** Central de mentira: guarda cada pedido (com os cabeçalhos que importam) e responde o que o teste armou. */
    static final class CentralFalsa {
        record Pedido(String metodo, String caminho, String corpo, String idempotencia, String nonce, boolean assinaturaValida) { }

        final HttpServer servidor;
        final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
        final AtomicReference<Integer> statusPlanos = new AtomicReference<>(200);
        final AtomicReference<String> planos = new AtomicReference<>("[]");
        final AtomicReference<Integer> statusAssinatura = new AtomicReference<>(201);
        final AtomicReference<String> assinatura = new AtomicReference<>("{}");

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
                boolean valida = "saida-p".equals(h.getFirst(IntegracaoFiltro.CHAVE)) && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                pedidos.add(new Pedido(troca.getRequestMethod(), caminho, new String(corpoReq, StandardCharsets.UTF_8),
                        h.getFirst("Idempotency-Key"), h.getFirst(IntegracaoFiltro.NONCE), valida));
                int codigo;
                String corpo;
                if (!valida) {
                    codigo = 401;
                    corpo = "{}";
                } else if (caminho.endsWith("/planos")) {
                    codigo = statusPlanos.get();
                    corpo = planos.get();
                } else if (caminho.endsWith("/assinatura")) {
                    codigo = statusAssinatura.get();
                    corpo = assinatura.get();
                } else if (caminho.contains("/direitos")) {
                    codigo = 200;
                    corpo = "{\"itens\":[],\"total\":0}";
                } else {
                    codigo = 200;
                    corpo = "{}";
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

        List<Pedido> assinaturas(UUID consultoria) {
            return pedidos.stream().filter(p -> p.caminho().equals(
                    "/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/assinatura")).toList();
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
    @Autowired private ContaLocalRepositorio contas;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        CENTRAL.statusPlanos.set(200);
        CENTRAL.statusAssinatura.set(201);
        admin = api.cadastrarTreinador(ApiDeTeste.emailUnico("admin-assina"));
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
    }

    private record Resposta(int status, String texto, JsonNode corpo) { }

    private Resposta assinar(JsonNode login, String chave, Map<String, Object> corpo) throws Exception {
        MockHttpServletRequestBuilder req = MockMvcRequestBuilders.post("/minha-conta/assinatura")
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)).header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo));
        if (chave != null) {
            req.header("Idempotency-Key", chave);
        }
        var r = mvc.perform(req).andReturn().getResponse();
        String texto = r.getContentAsString(StandardCharsets.UTF_8);
        return new Resposta(r.getStatus(), texto, texto.isBlank() ? json.nullNode() : json.readTree(texto));
    }

    private static Map<String, Object> pedido(String documento) {
        Map<String, Object> corpo = new HashMap<>(Map.of("planoCodigo", "STARTER", "periodicidade", "MENSAL", "aceiteTermos", true));
        if (documento != null) {
            corpo.put("documento", documento);
        }
        return corpo;
    }

    private static String chave() {
        return "assinatura-" + UUID.randomUUID();
    }

    private List<String> auditoriaDaAssinatura() {
        return jdbc.queryForList("select resumo from auditoria where consultoria_id = ? and acao = 'ASSINATURA_SOLICITADA'",
                String.class, consultoria);
    }

    private static final String COBRANCA = """
            {"cobrancaId":"7b1c0000-0000-4000-8000-000000000001","valor":28.35,"vencimento":"2026-12-21",
             "descricao":"Assinatura Starter — 21/12/2026 a 31/12/2026 (proporcional)"}""";

    @Test
    void planosVemDaCentralComoEstaoEAssinados() throws Exception {
        CENTRAL.planos.set("""
                [{"codigo":"STARTER","nome":"Starter","baseMensal":79.90,"baseAnual":797.00,"valorPorAluno":1.50,
                  "limiteAlunos":30,"limiteEquipe":1,"funcionalidades":["EQUIPE","MOBILIDADE","PDF"],"campoFuturo":"x"},
                 {"codigo":"PRO","nome":"Pro","baseMensal":199.90,"baseAnual":null,"valorPorAluno":0.99,
                  "limiteAlunos":null,"limiteEquipe":null,"funcionalidades":[]}]""");

        var r = mvc.perform(MockMvcRequestBuilders.get("/minha-conta/planos").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                .header("X-Treinos-Cliente", "nativo")).andReturn().getResponse();
        String texto = r.getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getStatus()).as(texto).isEqualTo(200);
        // Valor como a Central mandou, sem arredondar nem trocar a escala.
        assertThat(texto).contains("\"baseMensal\":79.90", "\"baseAnual\":797.00", "\"valorPorAluno\":1.50");
        JsonNode planos = json.readTree(texto);
        assertThat(planos).hasSize(2);
        assertThat(planos.get(0).path("codigo").asString()).isEqualTo("STARTER");
        assertThat(planos.get(0).path("limiteAlunos").asInt()).isEqualTo(30);
        assertThat(planos.get(0).path("funcionalidades")).hasSize(3);
        assertThat(planos.get(1).path("baseAnual").isNull()).isTrue();
        assertThat(planos.get(1).path("limiteAlunos").isNull()).isTrue();
        CentralFalsa.Pedido ultimo = CENTRAL.pedidos.getLast();
        assertThat(ultimo.metodo()).isEqualTo("GET");
        assertThat(ultimo.caminho()).isEqualTo("/integracao/v1/produtos/TREINOS/planos");
        assertThat(ultimo.assinaturaValida()).isTrue();

        CENTRAL.statusPlanos.set(500);
        assertThat(api.get("/minha-conta/planos", admin, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");
        CENTRAL.statusPlanos.set(200);
        CENTRAL.planos.set("não é json");
        assertThat(api.get("/minha-conta/planos", admin, 502).path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");
    }

    @Test
    void assinarRepassaAChaveDaSessaoComOsTermosESemRepetirODocumento() throws Exception {
        CENTRAL.assinatura.set(COBRANCA);
        String chave = chave();

        Resposta r = assinar(admin, chave, pedido(DOCUMENTO));
        assertThat(r.status()).as(r.texto()).isEqualTo(200);
        assertThat(r.corpo().path("cobrancaId").asString()).isEqualTo("7b1c0000-0000-4000-8000-000000000001");
        assertThat(r.texto()).contains("\"valor\":28.35");
        assertThat(r.corpo().path("vencimento").asString()).isEqualTo("2026-12-21");
        assertThat(r.corpo().path("descricao").asString()).startsWith("Assinatura Starter");
        assertThat(r.texto()).doesNotContain(DOCUMENTO);

        List<CentralFalsa.Pedido> enviados = CENTRAL.assinaturas(consultoria);
        assertThat(enviados).hasSize(1);
        CentralFalsa.Pedido primeiro = enviados.getFirst();
        assertThat(primeiro.metodo()).isEqualTo("POST");
        assertThat(primeiro.assinaturaValida()).isTrue();
        assertThat(primeiro.idempotencia()).isEqualTo(chave);
        JsonNode corpo = json.readTree(primeiro.corpo());
        assertThat(corpo.path("planoCodigo").asString()).isEqualTo("STARTER");
        assertThat(corpo.path("periodicidade").asString()).isEqualTo("MENSAL");
        assertThat(corpo.path("documento").asString()).isEqualTo(DOCUMENTO);
        assertThat(corpo.path("termosVersao").asString()).isEqualTo(Termos.VERSAO);
        assertThat(corpo.has("aceiteTermos")).isFalse();

        assertThat(auditoriaDaAssinatura()).containsExactly("Pediu a assinatura de um plano pelo app.");

        // Repetição com a mesma chave (a Central responde 200, a mesma cobrança): a chave vai igual, nonce novo e assinatura válida.
        CENTRAL.statusAssinatura.set(200);
        Resposta repetida = assinar(admin, chave, pedido(DOCUMENTO));
        assertThat(repetida.status()).isEqualTo(200);
        assertThat(repetida.corpo()).isEqualTo(r.corpo());
        enviados = CENTRAL.assinaturas(consultoria);
        assertThat(enviados).hasSize(2);
        assertThat(enviados.get(1).idempotencia()).isEqualTo(chave);
        assertThat(enviados.get(1).assinaturaValida()).isTrue();
        assertThat(enviados.get(1).nonce()).isNotBlank().isNotEqualTo(primeiro.nonce());

        // Sem documento (cliente que já tem): o campo nem vai.
        CENTRAL.statusAssinatura.set(201);
        assertThat(assinar(admin, chave(), pedido(null)).status()).isEqualTo(200);
        assertThat(json.readTree(CENTRAL.assinaturas(consultoria).getLast().corpo()).has("documento")).isFalse();
        assertThat(auditoriaDaAssinatura()).noneMatch(resumo -> resumo.contains(DOCUMENTO));
    }

    @Test
    void errosDaCentralVoltamComOMesmoCodigoEMensagemPropriaSemODocumento() throws Exception {
        Map<String, Integer> regras = Map.ofEntries(
                Map.entry("PLANO_NAO_ASSINAVEL", 422), Map.entry("ANUAL_INDISPONIVEL", 422),
                Map.entry("PERIODICIDADE_INDISPONIVEL", 422), Map.entry("DOCUMENTO_OBRIGATORIO", 422),
                Map.entry("DOCUMENTO_INVALIDO", 422), Map.entry("DOCUMENTO_DIVERGENTE", 422),
                Map.entry("IDEMPOTENCY_KEY_CONFLITO", 409), Map.entry("ASSINATURA_PENDENTE", 409),
                Map.entry("CONTRATACAO_NAO_EM_TESTE", 409), Map.entry("TROCA_IMEDIATA_PENDENTE", 409),
                Map.entry("PERIODO_JA_COBRADO", 409), Map.entry("DOCUMENTO_EM_USO", 409));
        for (var regra : regras.entrySet()) {
            CENTRAL.statusAssinatura.set(regra.getValue());
            CENTRAL.assinatura.set("{\"codigo\":\"" + regra.getKey() + "\",\"message\":\"Documento " + DOCUMENTO + " recusado.\"}");
            Resposta r = assinar(admin, chave(), pedido(DOCUMENTO));
            assertThat(r.status()).as(regra.getKey()).isEqualTo(regra.getValue());
            assertThat(r.corpo().path("codigo").asString()).isEqualTo(regra.getKey());
            assertThat(r.corpo().path("message").asString()).isEqualTo(FonteDaContaCentral.MENSAGENS_DA_ASSINATURA.get(regra.getKey()));
            assertThat(r.texto()).doesNotContain(DOCUMENTO);
        }
        assertThat(FonteDaContaCentral.MENSAGENS_DA_ASSINATURA.get("DOCUMENTO_OBRIGATORIO")).isEqualTo("Informe o CPF ou CNPJ.");
        assertThat(FonteDaContaCentral.MENSAGENS_DA_ASSINATURA.get("ASSINATURA_PENDENTE"))
                .isEqualTo("Você já tem uma assinatura aguardando pagamento.");

        Map<Integer, String[]> outros = Map.of(
                400, new String[]{"400", "DADOS_INVALIDOS"}, 404, new String[]{"404", "CONTA_NAO_ENCONTRADA"},
                503, new String[]{"503", "PAGAMENTO_INDISPONIVEL"}, 500, new String[]{"502", "CENTRAL_INDISPONIVEL"},
                403, new String[]{"502", "CENTRAL_INDISPONIVEL"});
        for (var outro : outros.entrySet()) {
            CENTRAL.statusAssinatura.set(outro.getKey());
            CENTRAL.assinatura.set("{\"codigo\":\"QUALQUER\",\"message\":\"" + DOCUMENTO + "\"}");
            Resposta r = assinar(admin, chave(), pedido(DOCUMENTO));
            assertThat(r.status()).as("central " + outro.getKey()).isEqualTo(Integer.parseInt(outro.getValue()[0]));
            assertThat(r.corpo().path("codigo").asString()).isEqualTo(outro.getValue()[1]);
            assertThat(r.texto()).doesNotContain(DOCUMENTO);
        }
        // Código de regra fora da lista: não repassa nada da Central.
        CENTRAL.statusAssinatura.set(409);
        CENTRAL.assinatura.set("{\"codigo\":\"OUTRO_CODIGO\",\"message\":\"x\"}");
        assertThat(assinar(admin, chave(), pedido(null)).corpo().path("codigo").asString()).isEqualTo("CENTRAL_INDISPONIVEL");

        assertThat(auditoriaDaAssinatura()).isEmpty();
    }

    @Test
    void semAceiteOuSemChaveDa400SemChamarACentral() throws Exception {
        Map<String, Object> semAceite = pedido(DOCUMENTO);
        semAceite.put("aceiteTermos", false);
        Resposta r = assinar(admin, chave(), semAceite);
        assertThat(r.status()).isEqualTo(400);
        assertThat(r.texto()).doesNotContain(DOCUMENTO);
        Map<String, Object> aceiteAusente = pedido(null);
        aceiteAusente.remove("aceiteTermos");
        assertThat(assinar(admin, chave(), aceiteAusente).status()).isEqualTo(400);

        Resposta semChave = assinar(admin, null, pedido(DOCUMENTO));
        assertThat(semChave.status()).isEqualTo(400);
        assertThat(semChave.corpo().path("codigo").asString()).isEqualTo("IDEMPOTENCY_KEY_INVALIDA");
        assertThat(assinar(admin, "x".repeat(101), pedido(null)).status()).isEqualTo(400);
        assertThat(assinar(admin, "com espaço", pedido(null)).status()).isEqualTo(400);

        assertThat(CENTRAL.assinaturas(consultoria)).isEmpty();
        assertThat(auditoriaDaAssinatura()).isEmpty();
    }

    @Test
    void soOAdministradorAssinaQuemTemSoContaLerVeOsPlanosMasNaoContrata() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Conta " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("CONTA_LER"))), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("so-conta"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        CENTRAL.planos.set("[]");
        api.get("/minha-conta/planos", membro, 200);
        Resposta recusada = assinar(membro, chave(), pedido(DOCUMENTO));
        assertThat(recusada.status()).isEqualTo(403);
        assertThat(recusada.corpo().path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(recusada.texto()).doesNotContain(DOCUMENTO);
        assertThat(CENTRAL.assinaturas(consultoria)).isEmpty();

        CENTRAL.assinatura.set(COBRANCA);
        assertThat(assinar(admin, chave(), pedido(DOCUMENTO)).status()).isEqualTo(200);
        assertThat(CENTRAL.assinaturas(consultoria)).hasSize(1);
    }

    @Test
    void semContaLerDa403EOTesteEncerradoSoDeixaOAdministrador() throws Exception {
        UUID alunoId = api.criarAluno(admin, "Aluno Fictício Assinatura");
        JsonNode aluno = api.convidarEEntrar(admin, alunoId);
        String perfil = null;
        for (JsonNode p : api.get("/perfis", admin, 200)) {
            if (p.path("nome").asString().equals("Assistente")) {
                perfil = p.path("id").asString();
            }
        }
        String emailMembro = ApiDeTeste.emailUnico("membro-assina");
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício", "email", emailMembro,
                "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        for (JsonNode semPermissao : List.of(membro, aluno)) {
            api.get("/minha-conta/planos", semPermissao, 403);
            assertThat(assinar(semPermissao, chave(), pedido(DOCUMENTO)).status()).isEqualTo(403);
        }
        assertThat(CENTRAL.assinaturas(consultoria)).isEmpty();

        // Teste encerrado (TRIAL vencido ontem, chave global desligada): o Administrador assina; equipe e aluno ficam fora.
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 1, "TRIAL", true, null, LocalDate.now(Fuso.BRASILIA).minusDays(1),
                "TESTE", "Teste", Map.of(), List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now()));
        api.get("/alunos", admin, 403);
        CENTRAL.planos.set("[]");
        api.get("/minha-conta/planos", admin, 200);
        CENTRAL.assinatura.set(COBRANCA);
        assertThat(assinar(admin, chave(), pedido(DOCUMENTO)).status()).isEqualTo(200);
        assertThat(CENTRAL.assinaturas(consultoria)).hasSize(1);
        for (JsonNode fora : List.of(membro, aluno)) {
            api.get("/minha-conta/planos", fora, 401);
            assertThat(assinar(fora, chave(), pedido(DOCUMENTO)).status()).isEqualTo(401);
        }
        assertThat(CENTRAL.assinaturas(consultoria)).hasSize(1);
    }
}
