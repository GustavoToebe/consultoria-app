package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.plataforma.comum.auth.EnviadorDeEmail;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Várias contas por e-mail (V146, docs/planos/varias-contas-por-email-09-12.md): o mesmo e-mail tem uma conta em cada
 * consultoria. Login com senha e com código devolvem a escolha da conta quando a credencial bate em mais de uma; o token da escolha
 * é curto, de uso único e preso às contas que bateram; a redefinição manda um link por conta; acesso do aluno, convite de equipe e
 * cadastro aceitam o e-mail de outra consultoria. Só dados fictícios.
 */
@AutoConfigureMockMvc
class VariasContasPorEmailIntegrationTest extends AbstractIntegrationTest {

    private static final Pattern CODIGO = Pattern.compile("Seu código: (\\d{6})");
    private static final Pattern LINK_POR_CONTA = Pattern.compile("(Aluno|Treinador) em [^\\n]*:\\n[^\\n]*#token=([^\\s\"<]+)");
    private static final String OUTRA_SENHA = "outra-senha-do-aluno-789";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;

    private ApiDeTeste api;
    private String email;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        email = ApiDeTeste.emailUnico("varias");
    }

    // ---- login com senha ----

    @Test
    void senhaQueBateEmDuasContasDevolveAEscolhaSemSessaoEAEscolhaAbreAConta() throws Exception {
        JsonNode aluno = alunoComSenha(ApiDeTeste.SENHA);
        JsonNode treinador = api.cadastrarTreinador(email); // o e-mail de aluno pode virar treinador de uma consultoria nova

        MvcResult web = login(email, ApiDeTeste.SENHA, false, 200);
        // Sem sessão: nenhum cookie de refresh (o do CSRF sai em toda resposta e não abre nada).
        assertThat(web.getResponse().getHeaders(HttpHeaders.SET_COOKIE)).noneMatch(c -> c.startsWith("TREINOS_REFRESH"));
        JsonNode resposta = api.ler(web);
        assertThat(resposta.has("accessToken")).isFalse();
        JsonNode escolha = resposta.path("escolha");
        assertThat(escolha.path("token").asString()).isNotBlank();
        assertThat(escolha.path("contas")).hasSize(2);
        Map<String, JsonNode> porPapel = new HashMap<>();
        escolha.path("contas").forEach(c -> porPapel.put(c.path("papel").asString(), c));
        assertThat(porPapel.get("ALUNO").path("usuarioId").asString()).isEqualTo(aluno.path("usuario").path("id").asString());
        assertThat(porPapel.get("ALUNO").path("consultoriaNome").asString()).isEqualTo(aluno.path("marca").path("nome").asString());
        assertThat(porPapel.get("TREINADOR").path("usuarioId").asString()).isEqualTo(treinador.path("usuario").path("id").asString());

        JsonNode sessao = escolher(escolha.path("token").asString(), porPapel.get("TREINADOR").path("usuarioId").asString(), null, 200);

        assertThat(api.get("/eu", sessao, 200).path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        // Uso único: o mesmo token não abre outra sessão, nem para a outra conta.
        assertThat(escolher(escolha.path("token").asString(), porPapel.get("ALUNO").path("usuarioId").asString(), null, 401)
                .path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");
    }

    @Test
    void senhaQueBateEmUmaContaSoEntraDiretoComoAntes() throws Exception {
        alunoComSenha(OUTRA_SENHA);
        api.cadastrarTreinador(email);

        JsonNode comoAluno = api.ler(login(email, OUTRA_SENHA, true, 200));
        JsonNode comoTreinador = api.ler(login(email, ApiDeTeste.SENHA, true, 200));

        assertThat(comoAluno.path("usuario").path("papel").asString()).isEqualTo("ALUNO");
        assertThat(comoTreinador.path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        assertThat(comoAluno.has("escolha")).isFalse();
    }

    @Test
    void senhaErradaComDuasContasEEmailInexistenteDaoOMesmoErro() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        api.cadastrarTreinador(email);

        JsonNode errada = api.ler(login(email, "senha-errada-000", true, 401));
        JsonNode inexistente = api.ler(login(ApiDeTeste.emailUnico("ninguem"), "senha-errada-000", true, 401));

        assertThat(errada.path("codigo").asString()).isEqualTo("CREDENCIAIS_INVALIDAS");
        assertThat(errada.path("message").asString()).isEqualTo(inexistente.path("message").asString());
        assertThat(errada.path("codigo").asString()).isEqualTo(inexistente.path("codigo").asString());
    }

    @Test
    void contaForaDoTokenTokenVencidoEContaQueMudouSaoRecusados() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        JsonNode treinador = api.cadastrarTreinador(email);
        String treinadorId = treinador.path("usuario").path("id").asString();

        String token = escolhaDoLogin().path("token").asString();
        // Conta que não estava no conjunto (de outra pessoa): recusa sem detalhe e o token continua valendo para as dele.
        String outraConta = api.novoTreinador().path("usuario").path("id").asString();
        assertThat(escolher(token, outraConta, null, 401).path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");
        assertThat(escolher("token-que-nao-existe", treinadorId, null, 401).path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");

        // Vencido.
        banco.update("update escolha_de_conta set expira_em = now() - interval '1 second' where usuario_id = ?::uuid", treinadorId);
        assertThat(escolher(token, treinadorId, null, 401).path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");

        // A conta mudou depois da escolha (a versão das credenciais subiu: senha, e-mail, desativação).
        String outroToken = escolhaDoLogin().path("token").asString();
        banco.update("update usuario set credenciais_versao = credenciais_versao + 1 where id = ?::uuid", treinadorId);
        assertThat(escolher(outroToken, treinadorId, null, 401).path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");
    }

    @Test
    void contaComMfaPedeOCodigoNaEscolhaSemGastarOToken() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        JsonNode treinador = api.cadastrarTreinador(email);
        String segredo = api.post("/eu/mfa/preparar", treinador, Map.of("senha", ApiDeTeste.SENHA), 200).path("segredo").asString();
        long passo = java.time.Instant.now().getEpochSecond() / 30;
        String recuperacao = api.post("/eu/mfa/ativar", treinador,
                Map.of("senha", ApiDeTeste.SENHA, "codigo", MfaIntegrationTest.codigo(segredo, passo)), 200)
                .path("codigosDeRecuperacao").get(0).asString();
        String treinadorId = treinador.path("usuario").path("id").asString();

        String token = escolhaDoLogin().path("token").asString();

        assertThat(escolher(token, treinadorId, null, 401).path("codigo").asString()).isEqualTo("MFA_NECESSARIO");
        assertThat(escolher(token, treinadorId, "0".repeat(32), 401).path("codigo").asString()).isEqualTo("MFA_CODIGO_INVALIDO");
        JsonNode sessao = escolher(token, treinadorId, recuperacao, 200);
        assertThat(api.get("/eu", sessao, 200).path("usuario").path("id").asString()).isEqualTo(treinadorId);
    }

    @Test
    void senhaProvisoriaNaEscolhaPedeANovaSemGastarOToken() throws Exception {
        String alunoId = alunoComSenha(ApiDeTeste.SENHA).path("usuario").path("id").asString();
        banco.update("update usuario set trocar_senha = true where id = ?::uuid", alunoId);
        api.cadastrarTreinador(email);

        String token = escolhaDoLogin().path("token").asString();
        assertThat(escolher(token, alunoId, null, null, 401).path("codigo").asString()).isEqualTo("TROCA_DE_SENHA_NECESSARIA");
        // A nova igual à provisória é recusada antes de gastar o token: dá para corrigir na mesma escolha.
        escolher(token, alunoId, null, ApiDeTeste.SENHA, 400);
        JsonNode sessao = escolher(token, alunoId, null, OUTRA_SENHA, 200);
        assertThat(api.get("/eu", sessao, 200).path("usuario").path("id").asString()).isEqualTo(alunoId);
        assertThat(escolher(token, alunoId, null, OUTRA_SENHA, 401).path("codigo").asString()).isEqualTo("ESCOLHA_INVALIDA");
    }

    @Test
    void limiteDeTentativasEPorEmailSomandoAsContasEAEscolha() throws Exception {
        JsonNode aluno = alunoComSenha(ApiDeTeste.SENHA);
        String treinadorId = api.cadastrarTreinador(email).path("usuario").path("id").asString();
        for (int i = 0; i < 9; i++) {
            login(email, "senha-errada-000", true, 401);
        }
        // 10ª tentativa do e-mail: a senha certa ainda passa e devolve a escolha.
        String token = escolhaDoLogin().path("token").asString();

        // A escolha conta no mesmo balde do e-mail: a 11ª tentativa é 429, mesmo com o token certo.
        MvcResult bloqueada = mvc.perform(post("/auth/login/escolher").header("X-Treinos-Cliente", "nativo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("token", token, "usuarioId", aluno.path("usuario").path("id").asString()))))
                .andExpect(status().isTooManyRequests()).andReturn();
        assertThat(bloqueada.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
        login(email, ApiDeTeste.SENHA, true, 429);
        // O bloqueio que cruzou o limite na escolha vira LOGIN_BLOQUEADO, como no login: uma linha em cada conta do e-mail, só uma vez.
        for (String conta : List.of(aluno.path("usuario").path("id").asString(), treinadorId)) {
            assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'LOGIN_BLOQUEADO' and entidade_id = ?::uuid",
                    Integer.class, conta)).isOne();
        }
    }

    @Test
    void limiteDeQuemTemSessaoEDaContaENaoTravaOLoginDoMesmoEmailEmOutraConsultoria() throws Exception {
        // Outra consultoria tem uma conta com o mesmo e-mail (e a sessão dela); a troca de senha errada demais só trava essa conta.
        JsonNode outraConta = alunoComSenha(OUTRA_SENHA);
        api.cadastrarTreinador(email);
        int tentativas = 0;
        MvcResult ultima;
        do {
            ultima = mvc.perform(put("/eu/senha").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(outraConta))
                            .header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("senhaAtual", "nao-e-esta-123", "senhaNova", "outra-senha-456"))))
                    .andReturn();
        } while (ultima.getResponse().getStatus() == 400 && ++tentativas < 20);
        assertThat(ultima.getResponse().getStatus()).isEqualTo(429);

        // O login da pessoa com o mesmo e-mail (balde do e-mail) segue livre.
        assertThat(api.ler(login(email, ApiDeTeste.SENHA, true, 200)).path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
    }

    // ---- cada entrada aceita só o seu público ----

    @Test
    void contaDeOutroPublicoRespondeIgualASenhaErrada() throws Exception {
        String soAluno = email;
        alunoComSenha(ApiDeTeste.SENHA);
        String soTreinador = ApiDeTeste.emailUnico("equipe");
        api.cadastrarTreinador(soTreinador);

        for (String[] caso : new String[][] {{soAluno, "TREINADOR", "ALUNO"}, {soTreinador, "ALUNO", "TREINADOR"}}) {
            MvcResult outroPublico = loginNaEntrada(caso[0], ApiDeTeste.SENHA, caso[1], 401);
            MvcResult errada = loginNaEntrada(caso[0], "senha-errada-000", caso[1], 401);
            assertThat(erroSemIdentificadores(outroPublico)).isEqualTo(erroSemIdentificadores(errada));
            assertThat(api.ler(outroPublico).path("codigo").asString()).isEqualTo("CREDENCIAIS_INVALIDAS");
            assertThat(outroPublico.getResponse().getHeaderNames()).containsExactlyInAnyOrderElementsOf(errada.getResponse().getHeaderNames());
            assertThat(outroPublico.getResponse().getHeaders(HttpHeaders.SET_COOKIE)).noneMatch(c -> c.startsWith("TREINOS_REFRESH"));
            assertThat(api.ler(loginNaEntrada(caso[0], ApiDeTeste.SENHA, caso[2], 200)).path("usuario").path("papel").asString())
                    .isEqualTo(caso[2]);
        }
    }

    @Test
    void mesmoEmailESenhaNosDoisPublicosCadaEntradaAbreASuaContaSemEscolha() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        api.cadastrarTreinador(email);

        for (String publico : List.of("ALUNO", "TREINADOR")) {
            JsonNode resposta = api.ler(loginNaEntrada(email, ApiDeTeste.SENHA, publico, 200));
            assertThat(resposta.has("escolha")).isFalse();
            assertThat(resposta.path("usuario").path("papel").asString()).isEqualTo(publico);
        }
        // Sem o campo (aplicativo de computador já instalado): como antes.
        escolhaDoLogin();
        loginNaEntrada(email, ApiDeTeste.SENHA, "OUTRO", 400);
    }

    @Test
    void escolhaDaEntradaSoValeParaAsContasDoPublico() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        alunoComSenha(ApiDeTeste.SENHA);
        String treinadorId = api.cadastrarTreinador(email).path("usuario").path("id").asString();

        JsonNode escolha = api.ler(loginNaEntrada(email, ApiDeTeste.SENHA, "ALUNO", 200)).path("escolha");

        assertThat(escolha.path("contas")).hasSize(2);
        escolha.path("contas").forEach(c -> assertThat(c.path("papel").asString()).isEqualTo("ALUNO"));
        assertThat(escolher(escolha.path("token").asString(), treinadorId, null, 401).path("codigo").asString())
                .isEqualTo("ESCOLHA_INVALIDA");
    }

    @Test
    void entradaErradaNaoRevelaMfaNemSenhaProvisoria() throws Exception {
        String alunoId = alunoComSenha(OUTRA_SENHA).path("usuario").path("id").asString();
        banco.update("update usuario set trocar_senha = true where id = ?::uuid", alunoId);
        JsonNode treinador = api.cadastrarTreinador(email);
        String segredo = api.post("/eu/mfa/preparar", treinador, Map.of("senha", ApiDeTeste.SENHA), 200).path("segredo").asString();
        api.post("/eu/mfa/ativar", treinador, Map.of("senha", ApiDeTeste.SENHA,
                "codigo", MfaIntegrationTest.codigo(segredo, java.time.Instant.now().getEpochSecond() / 30)), 200);

        assertThat(api.ler(loginNaEntrada(email, ApiDeTeste.SENHA, "ALUNO", 401)).path("codigo").asString())
                .isEqualTo("CREDENCIAIS_INVALIDAS");
        assertThat(api.ler(loginNaEntrada(email, ApiDeTeste.SENHA, "TREINADOR", 401)).path("codigo").asString())
                .isEqualTo("MFA_NECESSARIO");
        assertThat(api.ler(loginNaEntrada(email, OUTRA_SENHA, "TREINADOR", 401)).path("codigo").asString())
                .isEqualTo("CREDENCIAIS_INVALIDAS");
        assertThat(api.ler(loginNaEntrada(email, OUTRA_SENHA, "ALUNO", 401)).path("codigo").asString())
                .isEqualTo("TROCA_DE_SENHA_NECESSARIA");
    }

    @Test
    void senhaCertaNaEntradaErradaContaNoLimiteComoSenhaErrada() throws Exception {
        api.cadastrarTreinador(email);
        for (int i = 0; i < 10; i++) {
            loginNaEntrada(email, ApiDeTeste.SENHA, "ALUNO", 401);
        }
        MvcResult bloqueada = loginNaEntrada(email, ApiDeTeste.SENHA, "TREINADOR", 429);
        assertThat(bloqueada.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
    }

    // ---- código por e-mail ----

    @Test
    void codigoQueValeEmDuasContasDeAlunoDevolveAEscolha() throws Exception {
        JsonNode treinadorA = api.novoTreinador();
        JsonNode treinadorB = api.novoTreinador();
        // Acesso automático pelo e-mail: o mesmo e-mail ganha conta (sem senha) nas duas consultorias.
        api.post("/alunos", treinadorA, Map.of("nome", "Aluno Fictício A", "email", email), 200);
        UUID alunoB = UUID.fromString(api.post("/alunos", treinadorB, Map.of("nome", "Aluno Fictício B", "email", email), 200)
                .path("id").asString());
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isEqualTo(2);

        api.post("/auth/otp/solicitar", null, Map.of("email", email), 202);
        await().atMost(Duration.ofSeconds(15)).until(() -> !EmailDeTeste.para(email).isEmpty());
        List<EnviadorDeEmail.Mensagem> enviadas = EmailDeTeste.para(email);
        assertThat(enviadas).hasSize(1); // um e-mail só, o mesmo código para as duas contas
        assertThat(enviadas.getFirst().assunto()).isEqualTo("Seu código de acesso"); // sem o nome de uma consultoria
        Matcher m = CODIGO.matcher(enviadas.getFirst().texto());
        assertThat(m.find()).isTrue();

        JsonNode escolha = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", m.group(1)), 200).path("escolha");

        assertThat(escolha.path("contas")).hasSize(2);
        escolha.path("contas").forEach(c -> assertThat(c.path("papel").asString()).isEqualTo("ALUNO"));
        String daB = banco.queryForObject("select id::text from usuario where aluno_id = ?", String.class, alunoB);
        JsonNode sessao = escolher(escolha.path("token").asString(), daB, null, 200);
        assertThat(api.get("/eu", sessao, 200).path("aluno").path("id").asString()).isEqualTo(alunoB.toString());
        // O código também foi gasto: não abre outra sessão.
        api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", m.group(1)), 401);
    }

    // ---- redefinição ----

    @Test
    void redefinicaoComDuasContasMandaUmLinkPorContaNoMesmoEmail() throws Exception {
        alunoComSenha(ApiDeTeste.SENHA);
        JsonNode treinador = api.cadastrarTreinador(email);
        // Treinador com MFA: o link por conta (convite do módulo) passa pelo mesmo redefinir da conta única, que pede o código.
        String segredo = api.post("/eu/mfa/preparar", treinador, Map.of("senha", ApiDeTeste.SENHA), 200).path("segredo").asString();
        JsonNode ativacao = api.post("/eu/mfa/ativar", treinador, Map.of("senha", ApiDeTeste.SENHA,
                "codigo", MfaIntegrationTest.codigo(segredo, java.time.Instant.now().getEpochSecond() / 30)), 200);
        String recuperacao = ativacao.path("codigosDeRecuperacao").get(0).asString();
        // Um refresh vivo antes da troca (ativar o MFA abre uma sessão nova; o refresh gira: guarda o novo).
        String refreshVivo = refresh(ativacao.path("sessao").path("refreshToken").asString(), 200).path("refreshToken").asString();

        Map<String, String> primeiro = pedirRedefinicao(1);
        assertThat(primeiro).containsOnlyKeys("Aluno", "Treinador");
        assertThat(ultimaRedefinicao().texto()).contains("Treinador em " + treinador.path("marca").path("nome").asString());
        // Um segundo pedido derruba os links do primeiro, como na conta única (cada novo token apaga o anterior da conta).
        Map<String, String> tokens = pedirRedefinicao(2);
        assertThat(tokens).containsOnlyKeys("Aluno", "Treinador");
        for (String antigo : primeiro.values()) {
            assertThat(redefinir(antigo, "senha-qualquer-987", null, 400).path("codigo").asString()).isEqualTo("LINK_INVALIDO");
        }

        String nova = "senha-nova-do-treinador-321";
        assertThat(redefinir(tokens.get("Treinador"), nova, null, 401).path("codigo").asString()).isEqualTo("MFA_NECESSARIO");
        redefinir(tokens.get("Treinador"), nova, recuperacao, 204);
        // Uso único: o mesmo link com outro código de recuperação válido não troca a senha de novo.
        String outraRecuperacao = ativacao.path("codigosDeRecuperacao").get(1).asString();
        assertThat(redefinir(tokens.get("Treinador"), "mais-uma-senha-741", outraRecuperacao, 400).path("codigo").asString())
                .isEqualTo("LINK_INVALIDO");
        refresh(refreshVivo, 401);

        // Só a conta do link mudou: cada senha agora bate numa conta só (a do treinador ainda pede o MFA).
        assertThat(api.ler(login(email, nova, true, 401)).path("codigo").asString()).isEqualTo("MFA_NECESSARIO");
        assertThat(api.ler(login(email, ApiDeTeste.SENHA, true, 200)).path("usuario").path("papel").asString()).isEqualTo("ALUNO");
        // O link da outra conta caiu? Não: cada conta tem o seu, e o do aluno continua valendo.
        redefinir(tokens.get("Aluno"), "senha-nova-do-aluno-654", null, 204);
    }

    // ---- unicidade por consultoria ----

    @Test
    void naMesmaConsultoriaOEmailContinuaUnicoEEmOutraEstaLivre() throws Exception {
        JsonNode treinadorA = api.novoTreinador();
        String codigo = api.post("/alunos/" + api.criarAluno(treinadorA, "Aluno Fictício") + "/convite", treinadorA, null, 200)
                .path("codigo").asString();
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", email, "senha", ApiDeTeste.SENHA), 200);

        // Mesma consultoria: outro aluno com o mesmo e-mail continua recusado.
        String outro = api.post("/alunos/" + api.criarAluno(treinadorA, "Outro Aluno Fictício") + "/convite", treinadorA, null, 200)
                .path("codigo").asString();
        assertThat(api.post("/publico/convites/aceitar", null, Map.of("codigo", outro, "email", email, "senha", ApiDeTeste.SENHA), 409)
                .path("codigo").asString()).isEqualTo("EMAIL_EM_USO");

        // Outra consultoria: o convite de equipe com o e-mail do aluno cria o treinador.
        JsonNode treinadorB = api.novoTreinador();
        String perfil = api.get("/eu", treinadorB, 200).path("perfil").path("id").asString();
        String convite = api.post("/usuarios/convites", treinadorB, Map.of("nome", "Membro Fictício", "email", email, "perfilId", perfil), 200)
                .path("codigo").asString();
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite, "senha", OUTRA_SENHA), 200);
        assertThat(membro.path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isEqualTo(2);

        // E na mesma consultoria do membro, outro convite de equipe com o e-mail é recusado.
        assertThat(api.post("/usuarios/convites", treinadorB, Map.of("nome", "Membro Fictício", "email", email, "perfilId", perfil), 409)
                .path("codigo").asString()).isEqualTo("EMAIL_EM_USO");
    }

    @Test
    void cadastroPublicoNaoCriaSegundaContaDeTreinadorParaOMesmoEmail() throws Exception {
        api.cadastrarTreinador(email);
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();

        mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Outra Consultoria", "Treinador Teste", email))))
                .andExpect(status().isAccepted());

        // A resposta é o mesmo 202, mas nada é gravado nem enviado: o e-mail já é treinador (a decisão é síncrona, antes do envio).
        assertThat(banco.queryForObject("select count(*) from cadastro_pendente where lower(email) = ?", Integer.class, email)).isZero();
        assertThat(ApiDeTeste.mensagensDeCadastro(email)).hasSize(antes);
    }

    // ---- ajudantes ----

    /** Aluno numa consultoria nova, com o {@link #email} e a senha dada (convite aceito). Devolve o login dele. */
    private JsonNode alunoComSenha(String senha) throws Exception {
        JsonNode treinador = api.novoTreinador();
        String codigo = api.post("/alunos/" + api.criarAluno(treinador, "Aluno Fictício") + "/convite", treinador, null, 200)
                .path("codigo").asString();
        return api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", email, "senha", senha), 200);
    }

    private MvcResult login(String conta, String senha, boolean nativo, int esperado) throws Exception {
        var req = post("/auth/login").contentType(MediaType.APPLICATION_JSON).content(api.corpoLogin(conta, senha));
        if (nativo) {
            req.header("X-Treinos-Cliente", "nativo");
        }
        return mvc.perform(req).andExpect(status().is(esperado)).andReturn();
    }

    private MvcResult loginNaEntrada(String conta, String senha, String publico, int esperado) throws Exception {
        return mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", conta, "senha", senha, "publico", publico))))
                .andExpect(status().is(esperado)).andReturn();
    }

    private Map<String, String> erroSemIdentificadores(MvcResult r) throws Exception {
        Map<String, String> campos = new HashMap<>();
        api.ler(r).properties().forEach(e -> campos.put(e.getKey(), e.getValue().toString()));
        assertThat(campos.remove("timestamp")).isNotNull();
        assertThat(campos.remove("requestId")).isNotNull();
        return campos;
    }

    private JsonNode escolhaDoLogin() throws Exception {
        JsonNode escolha = api.ler(login(email, ApiDeTeste.SENHA, true, 200)).path("escolha");
        assertThat(escolha.path("contas")).hasSize(2);
        return escolha;
    }

    /** Pede a redefinição do {@link #email} e devolve os links por conta do {@code n}-ésimo e-mail de redefinição (papel → token). */
    private Map<String, String> pedirRedefinicao(int n) throws Exception {
        mvc.perform(post("/auth/esqueci-senha").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email)))).andExpect(status().isAccepted());
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream()
                .filter(e -> e.assunto().startsWith("Redefinição")).count() >= n);
        assertThat(EmailDeTeste.para(email).stream().filter(e -> e.assunto().startsWith("Redefinição")).count()).isEqualTo(n);
        Map<String, String> tokens = new LinkedHashMap<>();
        Matcher m = LINK_POR_CONTA.matcher(ultimaRedefinicao().texto());
        while (m.find()) {
            tokens.put(m.group(1), m.group(2));
        }
        return tokens;
    }

    private EnviadorDeEmail.Mensagem ultimaRedefinicao() {
        return EmailDeTeste.para(email).stream().filter(e -> e.assunto().startsWith("Redefinição")).toList().getLast();
    }

    private JsonNode redefinir(String token, String novaSenha, String codigoMfa, int esperado) throws Exception {
        Map<String, Object> corpo = new HashMap<>(Map.of("token", token, "novaSenha", novaSenha));
        if (codigoMfa != null) {
            corpo.put("codigoMfa", codigoMfa);
        }
        MvcResult r = mvc.perform(post("/auth/redefinir-senha").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andExpect(status().is(esperado)).andReturn();
        return esperado == 204 ? null : api.ler(r);
    }

    private JsonNode refresh(String refreshToken, int esperado) throws Exception {
        return api.ler(mvc.perform(post("/auth/refresh").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("refreshToken", refreshToken))))
                .andExpect(status().is(esperado)).andReturn());
    }

    private JsonNode escolher(String token, String usuarioId, String codigoMfa, int esperado) throws Exception {
        return escolher(token, usuarioId, codigoMfa, null, esperado);
    }

    private JsonNode escolher(String token, String usuarioId, String codigoMfa, String novaSenha, int esperado) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        if (novaSenha != null) {
            corpo.put("novaSenha", novaSenha);
        }
        corpo.put("token", token);
        corpo.put("usuarioId", usuarioId);
        if (codigoMfa != null) {
            corpo.put("codigoMfa", codigoMfa);
        }
        return api.post("/auth/login/escolher", null, corpo, esperado);
    }
}
