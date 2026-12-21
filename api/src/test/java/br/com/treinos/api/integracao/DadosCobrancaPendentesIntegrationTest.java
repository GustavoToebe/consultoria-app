package br.com.treinos.api.integracao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Hotfix do modal bloqueante de dados faltantes (V159):
 * <ul>
 *   <li>{@code GET /eu} expõe {@code dadosCobrancaPendentes=true} só para treinador com {@code CONTA_LER} quando a consultoria está marcada;</li>
 *   <li>{@code PUT /minha-conta/dados-cobranca} valida campos obrigatórios/formatos ({@code 400 DADOS_INVALIDOS} sem repetir o valor),
 *       envia {@code PUT /integracao/v1/produtos/TREINOS/instancias/{id}/dados-cobranca} assinado com HMAC à Central,
 *       repassa {@code 409 DOCUMENTO_EM_USO}, grava {@code usuario.telefone} e {@code consultoria.whatsapp} (se vazios) e zera {@code dados_cobranca_pendentes}.</li>
 * </ul>
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-dc:" + DadosCobrancaPendentesIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-dc",
        "treinos.integracao.chave-saida-segredo=" + DadosCobrancaPendentesIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS"
})
class DadosCobrancaPendentesIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA = "UFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQ";
    static final String SEGREDO_SAIDA = "U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NT";
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);

    static final class CentralFalsa {
        record Pedido(String metodo, String caminho, String corpo, boolean assinaturaValida) { }

        final HttpServer servidor;
        final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
        final AtomicReference<Integer> statusDados = new AtomicReference<>(204);
        final AtomicReference<String> corpoDados = new AtomicReference<>("");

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
                boolean valida = "saida-dc".equals(h.getFirst(IntegracaoFiltro.CHAVE))
                        && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                pedidos.add(new Pedido(troca.getRequestMethod(), caminho, new String(corpoReq, StandardCharsets.UTF_8), valida));
                int codigo;
                String corpo;
                if (!valida) {
                    codigo = 401;
                    corpo = "{}";
                } else if (caminho.endsWith("/dados-cobranca")) {
                    codigo = statusDados.get();
                    corpo = corpoDados.get();
                } else if (caminho.contains("/direitos")) {
                    codigo = 200;
                    corpo = "{\"itens\":[],\"total\":0}";
                } else {
                    codigo = 200;
                    corpo = "{}";
                }
                if (codigo == 204) {
                    troca.sendResponseHeaders(204, -1);
                } else {
                    byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
                    troca.getResponseHeaders().add("Content-Type", "application/json");
                    troca.sendResponseHeaders(codigo, bytes.length);
                    troca.getResponseBody().write(bytes);
                }
                troca.close();
            });
            servidor.start();
        }

        String url() {
            return "http://127.0.0.1:" + servidor.getAddress().getPort();
        }

        List<Pedido> dadosCobranca(UUID consultoria) {
            String esperado = "/integracao/v1/produtos/TREINOS/instancias/" + consultoria + "/dados-cobranca";
            return pedidos.stream().filter(p -> "PUT".equals(p.metodo()) && esperado.equals(p.caminho())).toList();
        }
    }

    private static final CentralFalsa CENTRAL = new CentralFalsa();

    @DynamicPropertySource
    static void urlDaCentral(DynamicPropertyRegistry registry) {
        registry.add("treinos.integracao.central-url", CENTRAL::url);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    @BeforeEach
    void limparCentral() {
        CENTRAL.pedidos.clear();
        CENTRAL.statusDados.set(204);
        CENTRAL.corpoDados.set("");
    }

    @Test
    void euMostraDadosCobrancaPendentesSoParaTreinadorComContaLer() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        var admin = api.novoTreinador();
        UUID consultoriaId = consultoria(admin);
        marcarPendente(consultoriaId, true);

        // Administrador (tem CONTA_LER): recebe true.
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isTrue();

        // Aluno da mesma consultoria: sempre false.
        var alunoId = api.criarAluno(admin, "Aluno Fictício");
        var aluno = api.convidarEEntrar(admin, alunoId);
        assertThat(api.get("/eu", aluno, 200).path("dadosCobrancaPendentes").asBoolean()).isFalse();

        // Membro sem CONTA_LER (perfil Treinador): sempre false e não pode chamar PUT /minha-conta/dados-cobranca.
        trocarPerfil(admin, "Treinador");
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isFalse();
        assertThat(api.put("/minha-conta/dados-cobranca", admin, payloadValido(), 403).path("codigo").asString())
                .isEqualTo("PERMISSAO_NEGADA");

        // Voltando para Administrador com pendente=false: recebe false.
        trocarPerfil(admin, "Administrador");
        marcarPendente(consultoriaId, false);
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isFalse();
    }

    @Test
    void validacaoDeCamposObrigatoriosEFormatoDa400SemRepetirValorESemChamarCentral() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        var admin = api.novoTreinador();
        UUID consultoriaId = consultoria(admin);
        marcarPendente(consultoriaId, true);

        Map<String, Object> incompleto = payloadValido();
        incompleto.remove("whatsapp");
        incompleto.put("documento", "529.982.247-26"); // CPF inválido
        JsonNode erro = api.put("/minha-conta/dados-cobranca", admin, incompleto, 400);
        assertThat(erro.path("codigo").asString()).isEqualTo("DADOS_INVALIDOS");
        assertThat(erro.toString()).doesNotContain("529.982.247-26").doesNotContain("52998224726");
        assertThat(CENTRAL.dadosCobranca(consultoriaId)).isEmpty();
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isTrue();
    }

    @Test
    void salvarDadosCobrancaEnviaHmacParaCentralAtualizaTelefoneEZeraPendencia() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        var admin = api.novoTreinador();
        UUID consultoriaId = consultoria(admin);
        UUID usuarioId = UUID.fromString(admin.path("usuario").path("id").asString());
        marcarPendente(consultoriaId, true);
        jdbc.update("update usuario set telefone = null where id = ?", usuarioId);
        jdbc.update("update consultoria set whatsapp = null where id = ?", consultoriaId);

        api.put("/minha-conta/dados-cobranca", admin, payloadValido(), 204);

        var envios = CENTRAL.dadosCobranca(consultoriaId);
        assertThat(envios).hasSize(1);
        assertThat(envios.get(0).assinaturaValida()).isTrue();
        JsonNode enviado = json.readTree(envios.get(0).corpo());
        assertThat(enviado.path("tipoPessoa").asString()).isEqualTo("PF");
        assertThat(enviado.path("documento").asString()).isEqualTo("52998224725");
        assertThat(enviado.path("nomeCobranca").asString()).isEqualTo("Treinadora Fictícia");
        assertThat(enviado.path("whatsapp").asString()).isEqualTo("(45) 99999-8888");
        assertThat(enviado.path("cep").asString()).isEqualTo("85800-000");
        assertThat(enviado.path("logradouro").asString()).isEqualTo("Rua Fictícia");
        assertThat(enviado.path("numero").asString()).isEqualTo("100");
        assertThat(enviado.path("complemento").isMissingNode()).isTrue();
        assertThat(enviado.path("bairro").asString()).isEqualTo("Centro");
        assertThat(enviado.path("cidade").asString()).isEqualTo("Cascavel");
        assertThat(enviado.path("uf").asString()).isEqualTo("PR");

        // Grava telefone no usuário, WhatsApp na consultoria e zera dados_cobranca_pendentes.
        assertThat(jdbc.queryForObject("select telefone from usuario where id = ?", String.class, usuarioId))
                .isEqualTo("(45) 99999-8888");
        assertThat(jdbc.queryForObject("select whatsapp from consultoria where id = ?", String.class, consultoriaId))
                .isEqualTo("(45) 99999-8888");
        assertThat(jdbc.queryForObject("select dados_cobranca_pendentes from consultoria where id = ?", Boolean.class, consultoriaId))
                .isFalse();
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isFalse();
    }

    @Test
    void conflitoDocumentoEmUsoDaCentralRetorna409EMantemPendencia() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        var admin = api.novoTreinador();
        UUID consultoriaId = consultoria(admin);
        marcarPendente(consultoriaId, true);
        CENTRAL.statusDados.set(409);
        CENTRAL.corpoDados.set("{\"codigo\":\"DOCUMENTO_EM_USO\",\"message\":\"Este CPF ou CNPJ já está vinculado a outra conta.\"}");

        JsonNode erro = api.put("/minha-conta/dados-cobranca", admin, payloadValido(), 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("DOCUMENTO_EM_USO");
        assertThat(erro.path("message").asString()).contains("outra conta");
        assertThat(erro.toString()).doesNotContain("52998224725");
        assertThat(api.get("/eu", admin, 200).path("dadosCobrancaPendentes").asBoolean()).isTrue();
    }

    private UUID consultoria(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private void marcarPendente(UUID consultoriaId, boolean pendente) {
        jdbc.update("update consultoria set dados_cobranca_pendentes = ? where id = ?", pendente, consultoriaId);
    }

    private void trocarPerfil(JsonNode login, String nome) {
        jdbc.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = ?", login.path("usuario").path("id").asString(), nome);
    }

    private static Map<String, Object> payloadValido() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("tipoPessoa", "PF");
        m.put("documento", "529.982.247-25");
        m.put("nomeCobranca", "Treinadora Fictícia");
        m.put("whatsapp", "(45) 99999-8888");
        m.put("cep", "85800-000");
        m.put("logradouro", "Rua Fictícia");
        m.put("numero", "100");
        m.put("complemento", "");
        m.put("bairro", "Centro");
        m.put("cidade", "Cascavel");
        m.put("uf", "PR");
        return m;
    }
}
