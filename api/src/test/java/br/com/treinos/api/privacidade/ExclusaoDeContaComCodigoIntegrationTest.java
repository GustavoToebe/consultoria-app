package br.com.treinos.api.privacidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/**
 * "Excluir minha conta" de quem entra só com o código do e-mail (sem senha): o código de excluir é de uma finalidade só, uso único,
 * e o pedido sem senha nem código é recusado. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ExclusaoDeContaComCodigoIntegrationTest extends AbstractIntegrationTest {

    private static final Pattern CODIGO = Pattern.compile("Seu código: (\\d{6})");
    private static final String ASSUNTO_ENTRAR = "Seu código de acesso";
    private static final String ASSUNTO_EXCLUIR = "Código para excluir sua conta";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private String email;
    private UUID alunoId;
    private JsonNode login;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        email = ApiDeTeste.emailUnico("excluir-otp");
        alunoId = UUID.fromString(api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício Exclusão", "email", email), 200)
                .path("id").asString());
        int antes = mensagens(ASSUNTO_ENTRAR);
        api.post("/auth/otp/solicitar", null, Map.of("email", email), 202);
        login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", aguardarCodigo(ASSUNTO_ENTRAR, antes)), 200);
    }

    @Test
    void semSenhaNemCodigoERecusadoEFicaTudo() throws Exception {
        assertThat(api.post("/aluno/conta/excluir", login, pedido(null, null, "EXCLUIR"), 400).path("codigo").asString())
                .isEqualTo("CODIGO_OBRIGATORIO");
        // Conta sem senha: mesmo uma senha digitada não vale (não há com o que comparar).
        assertThat(api.post("/aluno/conta/excluir", login, pedido("qualquer-senha-123", null, "EXCLUIR"), 400).path("codigo").asString())
                .isEqualTo("CODIGO_OBRIGATORIO");
        api.post("/aluno/conta/excluir", login, pedido(null, "123456", "EXCLUIR"), 400);
        assertThat(ativo()).isTrue();
    }

    @Test
    void codigoErradoOuDeOutraFinalidadeNaoExclui() throws Exception {
        int antes = mensagens(ASSUNTO_EXCLUIR);
        assertThat(api.post("/aluno/conta/excluir/codigo", login, null, 202).path("aceito").asBoolean()).isTrue();
        String codigo = aguardarCodigo(ASSUNTO_EXCLUIR, antes);

        assertThat(api.post("/aluno/conta/excluir", login, pedido(null, errado(codigo), "EXCLUIR"), 400).path("codigo").asString())
                .isEqualTo("CODIGO_INVALIDO");
        // Confirmação errada recusa antes de gastar o código.
        api.post("/aluno/conta/excluir", login, pedido(null, codigo, "APAGAR"), 422);
        assertThat(ativo()).isTrue();

        // O código de criar a senha não serve para excluir.
        int antesSenha = mensagens("Código para criar sua senha");
        api.post("/eu/senha/codigo", login, null, 202);
        String deSenha = aguardarCodigo("Código para criar sua senha", antesSenha);
        if (!deSenha.equals(codigo)) {
            assertThat(api.post("/aluno/conta/excluir", login, pedido(null, deSenha, "EXCLUIR"), 400).path("codigo").asString())
                    .isEqualTo("CODIGO_INVALIDO");
        }
        assertThat(ativo()).isTrue();
    }

    @Test
    void comOCodigoCertoExcluiELimpaOsCodigosGuardados() throws Exception {
        int antes = mensagens(ASSUNTO_EXCLUIR);
        api.post("/aluno/conta/excluir/codigo", login, null, 202);
        String codigo = aguardarCodigo(ASSUNTO_EXCLUIR, antes);

        api.post("/aluno/conta/excluir", login, pedido(null, " " + codigo.substring(0, 3) + " " + codigo.substring(3), " excluir "), 204);

        assertThat(banco.queryForObject("select count(*) from aluno where id = ? and not ativo and anonimizado_em is not null",
                Integer.class, alunoId)).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from codigo_login_email where usuario_id = "
                + "(select id from usuario where aluno_id = ?)", Integer.class, alunoId)).isZero();
        api.get("/eu", login, 401);
        // O código gasto não entra nem de novo, e o e-mail não recebe mais códigos.
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 401);
    }

    @Test
    void soAlunoPedeOCodigoDeExcluir() throws Exception {
        api.post("/aluno/conta/excluir/codigo", treinador, null, 403);
        api.post("/aluno/conta/excluir/codigo", null, null, 401);
    }

    // ---- apoio ----

    private boolean ativo() {
        return Integer.valueOf(1).equals(banco.queryForObject(
                "select count(*) from aluno where id = ? and ativo and anonimizado_em is null", Integer.class, alunoId));
    }

    private static Map<String, Object> pedido(String senha, String codigoOtp, String confirmacao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        if (senha != null) {
            corpo.put("senha", senha);
        }
        if (codigoOtp != null) {
            corpo.put("codigoOtp", codigoOtp);
        }
        corpo.put("confirmacao", confirmacao);
        return corpo;
    }

    private int mensagens(String assuntoInicio) {
        return (int) EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith(assuntoInicio)).count();
    }

    private String aguardarCodigo(String assuntoInicio, int antes) {
        await().atMost(Duration.ofSeconds(15)).until(() -> mensagens(assuntoInicio) > antes);
        var ultima = EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith(assuntoInicio))
                .reduce((a, b) -> b).orElseThrow();
        Matcher m = CODIGO.matcher(ultima.texto());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private static String errado(String codigo) {
        return "000000".equals(codigo) ? "111111" : "000000";
    }
}
