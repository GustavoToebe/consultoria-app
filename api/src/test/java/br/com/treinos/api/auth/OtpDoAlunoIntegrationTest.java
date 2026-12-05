package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.web.Emails;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Entrar com o código de 6 dígitos do e-mail e criar a primeira senha (onboarding rápido do aluno): o aluno cadastrado com e-mail
 * ganha um usuário sem senha, o código vale uma vez, erra no máximo 5 vezes e nunca serve para outra finalidade. O e-mail é o
 * capturado pelo {@link EmailDeTeste} (despacho de verdade, em thread virtual). Só dados fictícios.
 */
@AutoConfigureMockMvc
class OtpDoAlunoIntegrationTest extends AbstractIntegrationTest {

    private static final Pattern CODIGO = Pattern.compile("Seu código: (\\d{6})");
    private static final String ASSUNTO_ENTRAR = "Seu código de acesso";
    private static final String ASSUNTO_SENHA = "Código para criar sua senha";
    private static final String SENHA_NOVA = "senha-nova-otp-456";
    private static final String IP_DE_TESTE = "127.0.0.1";
    private static final String OUTRO_IP = "10.9.9.9";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;
    @Autowired
    private LimiteTentativas limite;

    private ApiDeTeste api;
    private JsonNode treinador;
    private String email;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        email = ApiDeTeste.emailUnico("otp");
        alunoId = UUID.fromString(api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício OTP", "email", email), 200)
                .path("id").asString());
    }

    @Test
    void alunoCadastradoComEmailJaTemContaSemSenha() throws Exception {
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).path("temSenhaDefinida").asBoolean(true)).isFalse();
        assertThat(banco.queryForObject("select count(*) from usuario where aluno_id = ? and senha_hash is null and ativo",
                Integer.class, alunoId)).isEqualTo(1);
        // Sem senha, o login por senha não existe (nem com a senha padrão dos testes).
        mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(email, ApiDeTeste.SENHA))).andExpect(status().isUnauthorized());
        assertThat(api.get("/publico/configuracao", null, 200).path("otpEmailDisponivel").asBoolean()).isTrue();
    }

    @Test
    void entraComOCodigoEEleSoServeUmaVez() throws Exception {
        String codigo = pedirEntrada(email);

        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 200);
        assertThat(login.path("accessToken").asString()).isNotBlank();
        assertThat(login.path("usuario").path("papel").asString()).isEqualTo("ALUNO");
        JsonNode eu = api.get("/eu", login, 200);
        assertThat(eu.path("temSenha").asBoolean(true)).isFalse();
        // A sessão renova, e o mesmo código não entra de novo.
        api.post("/auth/refresh", null, Map.of("refreshToken", login.path("refreshToken").asString()), 200);
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 401);
    }

    @Test
    void emailSemAcessoRespondeOMesmo404EmTodosOsCasosENaoEnvia() throws Exception {
        // Decisão de 05/12: avisar na hora. Inexistente, aluno inativo, acesso desativado e conta da equipe dão a MESMA resposta.
        String desconhecido = ApiDeTeste.emailUnico("ninguem");
        String doTreinador = treinador.path("usuario").path("email").asString();
        String inativo = email;
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        String desativado = ApiDeTeste.emailUnico("otp-desativado");
        String idDesativado = api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício Desativado", "email", desativado), 200)
                .path("id").asString();
        api.post("/alunos/" + idDesativado + "/acesso/desativar", treinador, null, 200);
        int antesTreinador = EmailDeTeste.para(doTreinador).size();
        String ip = ipUnico();

        Map<String, Object> primeira = null;
        for (String quem : new String[] {desconhecido, inativo, desativado, doTreinador}) {
            MvcResult r = solicitar(quem, ip);
            assertThat(r.getResponse().getStatus()).isEqualTo(404);
            String texto = r.getResponse().getContentAsString();
            assertThat(texto).doesNotContain(quem).doesNotContain(quem.substring(0, quem.indexOf('@')));
            JsonNode corpo = json.readTree(texto);
            assertThat(corpo.propertyNames()).containsExactlyInAnyOrder("timestamp", "status", "error", "message", "codigo", "path",
                    "requestId", "fieldErrors");
            assertThat(corpo.path("codigo").asString()).isEqualTo("OTP_EMAIL_SEM_ACESSO");
            assertThat(corpo.path("message").asString())
                    .isEqualTo("Não encontramos acesso liberado para este e-mail. Confira com seu treinador o e-mail cadastrado.");
            Map<String, Object> comparavel = new java.util.LinkedHashMap<>();
            for (String campo : new String[] {"status", "error", "message", "codigo", "path", "fieldErrors"}) {
                comparavel.put(campo, corpo.path(campo).toString());
            }
            if (primeira == null) {
                primeira = comparavel;
            }
            assertThat(comparavel).isEqualTo(primeira);
        }

        Thread.sleep(300);
        assertThat(EmailDeTeste.para(desconhecido)).isEmpty();
        assertThat(EmailDeTeste.para(inativo)).isEmpty();
        assertThat(EmailDeTeste.para(desativado)).isEmpty();
        assertThat(EmailDeTeste.para(doTreinador)).hasSize(antesTreinador);
        api.post("/auth/otp/verificar", null, Map.of("email", desconhecido, "codigo", "123456"), 401);
        api.post("/auth/otp/verificar", null, Map.of("email", inativo, "codigo", "123456"), 401);
    }

    @Test
    void emailSemAcessoNaoGastaACotaPorHoraDoEmail() throws Exception {
        String depois = ApiDeTeste.emailUnico("otp-depois");
        String ip = ipUnico();
        for (int i = 0; i < 7; i++) {
            assertThat(solicitar(depois, ip).getResponse().getStatus()).isEqualTo(404);
        }
        // O aluno é cadastrado com esse e-mail: os 7 pedidos sem acesso não contaram nos 5 por hora dele.
        api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício Depois", "email", depois), 200);
        api.post("/auth/otp/verificar", null, Map.of("email", depois, "codigo", pedirEntrada(depois)), 200);
    }

    @Test
    void alunoPausadoPorAtrasoRecebeOCodigoEEntra() throws Exception {
        // A pausa por atraso mantém o usuário ativo: ele entra e vê a tela de acesso pausado, então não pode cair no 404.
        api.post("/financeiro/cobrancas-avulsas", treinador, Map.of(
                "pedidoId", UUID.randomUUID().toString(),
                "alunoIds", java.util.List.of(alunoId.toString()),
                "descricao", "Cobrança fictícia",
                "valorCentavos", 10_000,
                "primeiroVencimento", java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo")).minusDays(10).toString(),
                "parcelas", 1), 201);
        assertThat(api.post("/alunos/" + alunoId + "/pausar-acesso", treinador, null, 200).path("acessoDesativadoMotivo").asString())
                .isEqualTo("ATRASO");

        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", pedirEntrada(email)), 200);
        assertThat(login.path("usuario").path("papel").asString()).isEqualTo("ALUNO");
    }

    @Test
    void quintoErroApagaOCodigoEUmNovoPedidoFunciona() throws Exception {
        String codigo = pedirEntrada(email);
        String errado = errado(codigo);
        for (int i = 0; i < 5; i++) {
            api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", errado), 401);
        }
        // O código queimou: nem o certo vale.
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 401);
        assertThat(banco.queryForObject("select count(*) from codigo_login_email where usuario_id = "
                + "(select id from usuario where aluno_id = ?)", Integer.class, alunoId)).isZero();

        String novo = pedirEntrada(email);
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", novo), 200);
    }

    @Test
    void erroSemCodigoGuardadoNaoSomaNoBaldeDoEmail() throws Exception {
        // Quem chuta sem pedir código (nem o Turnstile do pedido passou) não trava a entrada alheia: o balde do dia só conta código vivo.
        // O balde já tem 9 dos 10 erros do dia; o limite de login do módulo (10 por conta) impede 12 chutes seguidos aqui.
        String normalizado = Emails.normalizar(email);
        for (int i = 0; i < 9; i++) {
            limite.otpErrou(normalizado, IP_DE_TESTE);
        }
        for (int i = 0; i < 3; i++) {
            api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", "123456"), 401);
        }
        assertThat(limite.otpErrosDoDiaCabem(normalizado, IP_DE_TESTE)).isTrue();
        String codigo = pedirEntrada(email);
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 200);
    }

    @Test
    void errosDeCodigoComOEmailDeUmTreinadorNaoTravamOLoginComSenhaDele() throws Exception {
        String doTreinador = treinador.path("usuario").path("email").asString();
        // Passa do teto de 10 por conta: o 11º em diante já é 429 do /auth/otp/verificar.
        for (int i = 0; i < 12; i++) {
            mvc.perform(post("/auth/otp/verificar").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("email", doTreinador, "codigo", "123456"))));
        }
        mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(doTreinador, ApiDeTeste.SENHA))).andExpect(status().isOk());
    }

    @Test
    void tetoDiarioDeErrosEPorEmailEIpEOutroIpDoAlunoSegueEntrando() throws Exception {
        String normalizado = Emails.normalizar(email);
        for (int i = 0; i < 10; i++) {
            limite.otpErrou(normalizado, OUTRO_IP);
        }
        assertThat(limite.otpErrosDoDiaCabem(normalizado, OUTRO_IP)).isFalse();
        assertThat(limite.otpErrosDoDiaCabem(normalizado, IP_DE_TESTE)).isTrue();
        // O pedido de código desse par e-mail e IP avisa o limite (429) em vez de fingir que enviou.
        MvcResult limitado = solicitar(email, OUTRO_IP);
        assertThat(limitado.getResponse().getStatus()).isEqualTo(429);
        assertThat(json.readTree(limitado.getResponse().getContentAsString()).path("codigo").asString()).isEqualTo("LOGIN_LIMITADO");
        assertThat(limitado.getResponse().getHeader("Retry-After")).isNotBlank();

        String codigo = pedirEntrada(email); // pedido do próprio aluno, de outro IP
        // O IP que estourou o teto não confere nada, nem com o código certo...
        mvc.perform(post("/auth/otp/verificar").with(r -> {
            r.setRemoteAddr(OUTRO_IP);
            return r;
        }).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email", email, "codigo", codigo))))
                .andExpect(status().isUnauthorized());
        // ...e o aluno, do IP dele, entra com o mesmo código (o teto do outro IP não gastou o código).
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 200);
    }

    @Test
    void codigoVencidoNaoEntra() throws Exception {
        String codigo = pedirEntrada(email);
        banco.update("update codigo_login_email set expira_em = now() - interval '1 minute' where usuario_id = "
                + "(select id from usuario where aluno_id = ?)", alunoId);
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 401);
    }

    @Test
    void trocarOEmailDeLoginApagaOCodigoPendente() throws Exception {
        String codigo = pedirEntrada(email);
        String novoEmail = ApiDeTeste.emailUnico("otp-novo");

        api.put("/alunos/" + alunoId + "/acesso/email", treinador, Map.of("email", novoEmail), 200);

        // O código pedido para o e-mail antigo não vale nem com o e-mail novo.
        api.post("/auth/otp/verificar", null, Map.of("email", novoEmail, "codigo", codigo), 401);
        assertThat(banco.queryForObject("select count(*) from codigo_login_email where usuario_id = "
                + "(select id from usuario where aluno_id = ?)", Integer.class, alunoId)).isZero();
        api.post("/auth/otp/verificar", null, Map.of("email", novoEmail, "codigo", pedirEntrada(novoEmail)), 200);
    }

    @Test
    void desativarOAcessoApagaOCodigoPendente() throws Exception {
        pedirEntrada(email);
        api.post("/alunos/" + alunoId + "/acesso/desativar", treinador, null, 200);
        assertThat(banco.queryForObject("select count(*) from codigo_login_email where usuario_id = "
                + "(select id from usuario where aluno_id = ?)", Integer.class, alunoId)).isZero();
    }

    @Test
    void novoPedidoInvalidaOCodigoAnterior() throws Exception {
        String primeiro = pedirEntrada(email);
        String segundo = pedirEntrada(email);
        if (!primeiro.equals(segundo)) {
            api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", primeiro), 401);
        }
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", segundo), 200);
    }

    @Test
    void sextoPedidoNaHoraDa429ComRetryAfterENaoEnvia() throws Exception {
        for (int i = 0; i < 5; i++) {
            assertThat(api.post("/auth/otp/solicitar", null, Map.of("email", email), 202).path("aceito").asBoolean()).isTrue();
        }
        MvcResult sexto = solicitar(email, IP_DE_TESTE);
        assertThat(sexto.getResponse().getStatus()).isEqualTo(429);
        JsonNode corpo = json.readTree(sexto.getResponse().getContentAsString());
        assertThat(corpo.path("codigo").asString()).isEqualTo("LOGIN_LIMITADO");
        assertThat(corpo.path("message").asString()).isEqualTo("Muitas tentativas de acesso. Aguarde e tente novamente.");
        assertThat(Long.parseLong(sexto.getResponse().getHeader("Retry-After"))).isBetween(1L, 3600L);
        await().atMost(Duration.ofSeconds(15)).until(() -> mensagens(email, ASSUNTO_ENTRAR) >= 5);
        Thread.sleep(300);
        assertThat(mensagens(email, ASSUNTO_ENTRAR)).isEqualTo(5);
    }

    @Test
    void entrarPeloCodigoDescartaASenhaProvisoriaDoTreinador() throws Exception {
        api.put("/alunos/" + alunoId + "/acesso", treinador, Map.of("email", email, "senha", "provisoria-123"), 200);
        String codigo = pedirEntrada(email);

        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 200);

        // A provisória (que a equipe conhece) sai; o refresh funciona (a marca de troca de senha também saiu).
        api.post("/auth/refresh", null, Map.of("refreshToken", login.path("refreshToken").asString()), 200);
        mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(email, "provisoria-123"))).andExpect(status().isUnauthorized());
        assertThat(api.get("/eu", login, 200).path("temSenha").asBoolean(true)).isFalse();
    }

    @Test
    void criaASenhaComOCodigoDeOutraFinalidadeNao() throws Exception {
        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", pedirEntrada(email)), 200);

        // Sem senha, trocar a senha não existe.
        assertThat(api.put("/eu/senha", login, Map.of("senhaAtual", "qualquer-coisa", "senhaNova", SENHA_NOVA), 409)
                .path("codigo").asString()).isEqualTo("SEM_SENHA_DEFINIDA");

        int antes = mensagens(email, ASSUNTO_SENHA);
        assertThat(api.post("/eu/senha/codigo", login, null, 202).path("aceito").asBoolean()).isTrue();
        String codigo = aguardarCodigo(email, ASSUNTO_SENHA, antes);

        // Código errado, senha fraca e sessão de outro papel não criam nada (e a senha fraca não queima o código).
        assertThat(api.post("/eu/senha/criar", login, Map.of("codigo", errado(codigo), "senhaNova", SENHA_NOVA), 400)
                .path("codigo").asString()).isEqualTo("CODIGO_INVALIDO");
        api.post("/eu/senha/criar", login, Map.of("codigo", codigo, "senhaNova", "curta"), 400);
        api.post("/eu/senha/codigo", treinador, null, 403);

        JsonNode nova = api.post("/eu/senha/criar", login, Map.of("codigo", codigo, "senhaNova", SENHA_NOVA), 200);
        assertThat(nova.path("accessToken").asString()).isNotBlank();
        assertThat(api.get("/eu", nova, 200).path("temSenha").asBoolean()).isTrue();
        api.get("/eu", login, 401); // a sessão antiga caiu
        mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(email, SENHA_NOVA))).andExpect(status().isOk());
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).path("temSenhaDefinida").asBoolean()).isTrue();
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'SENHA_ALTERADA' and resumo = 'Criou a própria senha.'"
                + " and entidade_id = (select id from usuario where aluno_id = ?)", Integer.class, alunoId)).isEqualTo(1);

        // Quem já tem senha usa "Trocar senha".
        assertThat(api.post("/eu/senha/codigo", nova, null, 409).path("codigo").asString()).isEqualTo("SENHA_JA_DEFINIDA");
        // O código gasto não vale de novo.
        api.post("/eu/senha/criar", nova, Map.of("codigo", codigo, "senhaNova", SENHA_NOVA), 409);
    }

    @Test
    void codigoDeEntrarNaoCriaSenha() throws Exception {
        String deEntrar = pedirEntrada(email);
        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", pedirEntrada(email)), 200);
        // O código de entrar já foi trocado pelo segundo pedido e, mesmo que valesse, a finalidade é outra.
        assertThat(api.post("/eu/senha/criar", login, Map.of("codigo", deEntrar, "senhaNova", SENHA_NOVA), 400)
                .path("codigo").asString()).isEqualTo("CODIGO_INVALIDO");
        assertThat(api.get("/eu", login, 200).path("temSenha").asBoolean(true)).isFalse();
    }

    // ---- apoio ----

    private String pedirEntrada(String destinatario) throws Exception {
        int antes = mensagens(destinatario, ASSUNTO_ENTRAR);
        assertThat(api.post("/auth/otp/solicitar", null, Map.of("email", destinatario), 202).path("aceito").asBoolean()).isTrue();
        return aguardarCodigo(destinatario, ASSUNTO_ENTRAR, antes);
    }

    private MvcResult solicitar(String destinatario, String ip) throws Exception {
        return mvc.perform(post("/auth/otp/solicitar").with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("email", destinatario)))).andReturn();
    }

    /** IP só do teste: o teto diário de e-mails sem acesso é por IP e a suíte divide o banco. */
    private static String ipUnico() {
        var r = java.util.concurrent.ThreadLocalRandom.current();
        return "10." + r.nextInt(1, 255) + "." + r.nextInt(1, 255) + "." + r.nextInt(1, 255);
    }

    private static int mensagens(String destinatario, String assuntoInicio) {
        return (int) EmailDeTeste.para(destinatario).stream().filter(m -> m.assunto().startsWith(assuntoInicio)).count();
    }

    private static String aguardarCodigo(String destinatario, String assuntoInicio, int antes) {
        await().atMost(Duration.ofSeconds(15)).until(() -> mensagens(destinatario, assuntoInicio) > antes);
        var ultima = EmailDeTeste.para(destinatario).stream().filter(m -> m.assunto().startsWith(assuntoInicio))
                .reduce((a, b) -> b).orElseThrow();
        Matcher m = CODIGO.matcher(ultima.texto());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private static String errado(String codigo) {
        return "000000".equals(codigo) ? "111111" : "000000";
    }
}
