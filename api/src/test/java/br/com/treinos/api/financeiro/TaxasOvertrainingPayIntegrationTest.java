package br.com.treinos.api.financeiro;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.integracao.HmacAssinatura;
import br.com.treinos.api.integracao.IntegracaoFiltro;
import br.com.treinos.api.integracao.TaxasAsaasService;
import br.com.treinos.api.web.Fuso;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /financeiro/overtraining-pay/taxas} contra uma Central de mentira que confere o HMAC (contrato 6.9): valores como a
 * Central mandou (em centavos e milésimos), prazo nulo preservado, cache curto (uma chamada para duas aberturas), falha da Central
 * (500, corpo fora do contrato) = 200 {@code disponivel=false} sem valor inventado, 403 sem {@code FINANCEIRO_LER} e para o aluno.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-t:" + TaxasOvertrainingPayIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-t",
        "treinos.integracao.chave-saida-segredo=" + TaxasOvertrainingPayIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS"
})
class TaxasOvertrainingPayIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA = "UFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQ";
    static final String SEGREDO_SAIDA = "U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NT";
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);
    private static final String ROTA = "/financeiro/overtraining-pay/taxas";

    private static final String CORPO_DA_CENTRAL = """
            {"aviso":"Valores da página de preços do Asaas.","atualizadoEm":"2026-12-14T15:30:00Z","taxas":[
              {"codigo":"PIX","descricao":"Pix recebido","valorFixo":1.99,"percentual":0,"unidade":"por transação","franquiaMensal":null,"prazoDias":null},
              {"codigo":"CREDITO_1X","descricao":"Cartão de crédito à vista","valorFixo":0.49,"percentual":2.99,"unidade":"por transação","franquiaMensal":null,"prazoDias":30}]}""";

    static final class CentralFalsa {
        record Pedido(String metodo, String caminho, boolean assinaturaValida) { }

        final HttpServer servidor;
        final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
        final AtomicReference<Integer> status = new AtomicReference<>(200);
        final AtomicReference<String> corpo = new AtomicReference<>(CORPO_DA_CENTRAL);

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
                boolean valida = "saida-t".equals(h.getFirst(IntegracaoFiltro.CHAVE)) && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                pedidos.add(new Pedido(troca.getRequestMethod(), caminho, valida));
                int codigo = valida ? status.get() : 401;
                byte[] bytes = (valida ? corpo.get() : "{}").getBytes(StandardCharsets.UTF_8);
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

        long chamadasDeTaxas() {
            return pedidos.stream().filter(p -> p.caminho().equals("/integracao/v1/produtos/TREINOS/taxas-asaas")).count();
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
    @Autowired private TaxasAsaasService servico;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        CENTRAL.status.set(200);
        CENTRAL.corpo.set(CORPO_DA_CENTRAL);
        CENTRAL.pedidos.clear();
        ReflectionTestUtils.setField(servico, "guardada", null);
        admin = api.novoTreinador();
    }

    private UUID consultoria() {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
    }

    private JsonNode membroCom(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void devolveAsTaxasDaCentralEmUnidadesInteirasComCacheEAssinatura() throws Exception {
        contas.gravarDireitos(new DireitosLocais(consultoria(), null, 1, "ATIVA", true, null, LocalDate.now(Fuso.BRASILIA).plusDays(30),
                "PRO", "Pro", Map.of(), List.of(), Instant.now(), "TAXA_PLATAFORMA", 500, 0L, 0L, null));

        JsonNode r = api.get(ROTA, admin, 200);
        api.get(ROTA, admin, 200);

        assertThat(r.path("disponivel").asBoolean()).isTrue();
        assertThat(r.path("aviso").asString()).startsWith("Valores da página");
        JsonNode pix = r.path("taxas").get(0);
        assertThat(pix.path("codigo").asString()).isEqualTo("PIX");
        assertThat(pix.path("valorFixoCentavos").asLong()).isEqualTo(199L);
        assertThat(pix.path("percentualMilesimos").asInt()).isZero();
        assertThat(pix.path("prazoDias").isNull()).isTrue();
        JsonNode cartao = r.path("taxas").get(1);
        assertThat(cartao.path("valorFixoCentavos").asLong()).isEqualTo(49L);
        assertThat(cartao.path("percentualMilesimos").asInt()).isEqualTo(2990);
        assertThat(cartao.path("prazoDias").asInt()).isEqualTo(30);
        assertThat(r.path("split").path("modo").asString()).isEqualTo("TAXA_PLATAFORMA");
        assertThat(r.path("split").path("percentualBps").asInt()).isEqualTo(500);
        assertThat(CENTRAL.chamadasDeTaxas()).as("a segunda abertura vem do cache").isEqualTo(1);
        assertThat(CENTRAL.pedidos).allMatch(CentralFalsa.Pedido::assinaturaValida);
    }

    @Test
    void centralForaDoArRespondeGraciosoSemValorNenhum() throws Exception {
        CENTRAL.status.set(500);

        JsonNode r = api.get(ROTA, admin, 200);

        assertThat(r.path("disponivel").asBoolean()).isFalse();
        assertThat(r.path("taxas")).isEmpty();
        assertThat(r.path("aviso").asString()).isEqualTo(TaxasOvertrainingPayService.AVISO_INDISPONIVEL);
        assertThat(r.path("atualizadoEm").isNull()).isTrue();
        assertThat(r.path("split").path("modo").asString()).isEqualTo("ISENTO");
    }

    @Test
    void corpoForaDoContratoTambemViraIndisponivel() throws Exception {
        CENTRAL.corpo.set("{\"taxas\":\"nada\"}");
        assertThat(api.get(ROTA, admin, 200).path("disponivel").asBoolean()).isFalse();
    }

    @Test
    void semFinanceiroLerEAlunoRecebem403() throws Exception {
        JsonNode semFinanceiro = membroCom(Set.of("ALUNO_LER"));
        assertThat(api.get(ROTA, semFinanceiro, 403).path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        assertThat(CENTRAL.chamadasDeTaxas()).isZero();

        JsonNode comFinanceiro = membroCom(Set.of("ALUNO_LER", "FINANCEIRO_LER"));
        assertThat(api.get(ROTA, comFinanceiro, 200).path("disponivel").asBoolean()).isTrue();

        UUID aluno = api.criarAluno(admin, "Aluno fictício");
        api.get(ROTA, api.convidarEEntrar(admin, aluno), 403);
    }
}
