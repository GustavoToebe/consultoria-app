package br.com.treinos.api.equipe;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.integracao.IntegracaoRepositorio;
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
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Convite de equipe com link compartilhável e código no e-mail (troca a regra do #206, que escondia o link). Quem convida recebe o
 * link para copiar ou compartilhar, mas só o link não aceita: o aceite pede o código de 6 dígitos que vai, na hora, ao e-mail
 * convidado (nunca a outro). Fecha de novo a pendência (a) da revisão de 10/12 (docs/planos/varias-contas-por-email-09-12.md): o
 * administrador da B não aceita o próprio convite com o e-mail de um aluno da A. Tudo pelo MockMvc direto (sem o atalho do
 * {@link ApiDeTeste#post}, que completa o código do e-mail). Só dados fictícios.
 */
@AutoConfigureMockMvc
class ConviteDeEquipeComCodigoNoEmailIntegrationTest extends AbstractIntegrationTest {

    private static final String ASSUNTO_DO_CODIGO = "Código para entrar na equipe";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;
    @Autowired
    private IntegracaoRepositorio integracao;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    @Test
    void quemConvidaRecebeOLinkMasSoODonoDoEmailAceitaComOCodigo() throws Exception {
        String email = ApiDeTeste.emailUnico("aluno-convidado");
        JsonNode treinadorA = api.novoTreinador();
        String codigoDoAluno = api.post("/alunos/" + api.criarAluno(treinadorA, "Aluno Fictício") + "/convite", treinadorA, null, 200)
                .path("codigo").asString();
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigoDoAluno, "email", email, "senha", ApiDeTeste.SENHA), 200);

        JsonNode treinadorB = api.novoTreinador();
        String nomeDaB = treinadorB.path("marca").path("nome").asString();
        JsonNode convite = convidar(treinadorB, email);

        // O link volta para quem convida (copiar, compartilhar) e é o mesmo do e-mail.
        String codigo = convite.path("codigo").asString();
        assertThat(convite.path("link").asString()).endsWith("/convite-equipe#" + codigo);
        assertThat(convite.path("emailEnviado").asBoolean()).isTrue();

        // A tela de aceite mostra o papel e o e-mail mascarado, nunca inteiro; consultar não manda código.
        JsonNode tela = consultar(codigo);
        assertThat(tela.path("papel").asString()).isEqualTo("Administrador");
        assertThat(tela.path("emailMascarado").asString()).isEqualTo("a***@teste.local");
        assertThat(tela.path("exigeCodigo").asBoolean()).isTrue();
        assertThat(codigosPara(email)).isEmpty();

        // Só o link não aceita (sem código, ou com qualquer código, antes de pedir um).
        assertThat(codigoDoErro(aceitar(codigo, null, ApiDeTeste.SENHA, 400))).isEqualTo("CODIGO_INVALIDO");
        assertThat(codigoDoErro(aceitar(codigo, "123456", ApiDeTeste.SENHA, 400))).isEqualTo("CODIGO_INVALIDO");

        // Quem tem o link pede o código: ele vai só ao e-mail do convite, mesmo com outro e-mail no corpo, e sem responder-para.
        String intruso = ApiDeTeste.emailUnico("intruso");
        enviarCodigo(Map.of("codigo", codigo, "email", intruso), 202);
        EnviadorDeEmail.Mensagem mensagem = aguardarCodigo(email, 0);
        assertThat(EmailDeTeste.para(intruso)).isEmpty();
        assertThat(mensagem.responderPara()).isNull();
        assertThat(mensagem.assunto()).isEqualTo(ASSUNTO_DO_CODIGO + " - " + nomeDaB);
        assertThat(mensagem.texto()).doesNotContain("/convite-equipe").doesNotContain(nomeDaB);
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'CONVITE_EQUIPE_CODIGO_ENVIADO' and usuario_id is null "
                + "and consultoria_id = (select consultoria_id from usuario where id = ?::uuid)", Integer.class, id(treinadorB))).isEqualTo(1);

        // O administrador da B, sem a caixa do aluno, não aceita; e até o aceite o convite não é conta (cadastro, Central, redefinição).
        String certo = ApiDeTeste.codigoDeSeisDigitos(mensagem);
        assertThat(codigoDoErro(aceitar(codigo, outro(certo), ApiDeTeste.SENHA, 400))).isEqualTo("CODIGO_INVALIDO");
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ? and papel = 'TREINADOR'", Integer.class, email))
                .isZero();
        assertThat(integracao.treinadorPorEmail(email)).isEmpty();
        mvc.perform(post("/auth/esqueci-senha").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email)))).andExpect(status().isAccepted());
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream().anyMatch(m -> m.assunto().startsWith("Redefinição")));
        assertThat(EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith("Redefinição")).toList().getLast().texto())
                .doesNotContain(nomeDaB).doesNotContain("Treinador em");
        int cadastrosAntes = ApiDeTeste.mensagensDeCadastro(email).size();
        mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nomeConsultoria", "Consultoria Própria", "nome", "Aluno Fictício", "email", email))))
                .andExpect(status().isAccepted());
        ApiDeTeste.aguardarMensagemDeCadastro(email, cadastrosAntes);

        // Senha recusada não gasta o código; o dono do e-mail aceita com o link e o código: a conta de treinador nasce na B.
        aceitar(codigo, certo, "curta", 400);
        JsonNode membro = ler(aceitar(codigo, certo, "senha-do-membro-456", 200));
        assertThat(membro.path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        assertThat(integracao.treinadorPorEmail(email)).get().extracting(IntegracaoRepositorio.TreinadorExistente::consultoriaId)
                .isEqualTo(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, id(treinadorB)));
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isEqualTo(2);

        // Reusar: o convite já foi aceito (o mesmo 404 de sempre), e o código não pede outro.
        aceitar(codigo, certo, "senha-do-membro-456", 404);
        enviarCodigo(Map.of("codigo", codigo), 404);
    }

    @Test
    void codigoErradoVencidoReenviadoOuDeOutroConviteNaoAceita() throws Exception {
        JsonNode admin = api.novoTreinador();
        String email = ApiDeTeste.emailUnico("membro");
        String codigo = convidar(admin, email).path("codigo").asString();
        String outroConvite = convidar(admin, ApiDeTeste.emailUnico("outro")).path("codigo").asString();

        enviarCodigo(Map.of("codigo", codigo), 202);
        String primeiro = ApiDeTeste.codigoDeSeisDigitos(aguardarCodigo(email, 0));

        // Reenvio antes de 60 s: 429 com Retry-After, e o código de antes segue valendo.
        MvcResult cedo = enviarCodigo(Map.of("codigo", codigo), 429);
        assertThat(cedo.getResponse().getHeader("Retry-After")).isNotBlank();

        // O código de um convite não vale em outro.
        enviarCodigo(Map.of("codigo", outroConvite), 202);
        aceitar(outroConvite, primeiro, ApiDeTeste.SENHA, 400);

        // Vencido não aceita.
        banco.update("update usuario_convite set codigo_aceite_expira_em = now() - interval '1 second' where codigo_hash = ?", hash(codigo));
        aceitar(codigo, primeiro, ApiDeTeste.SENHA, 400);

        // Pedir outro (passado o intervalo) derruba o anterior.
        liberarReenvio(codigo);
        enviarCodigo(Map.of("codigo", codigo), 202);
        String segundo = ApiDeTeste.codigoDeSeisDigitos(aguardarCodigo(email, 1));
        if (!segundo.equals(primeiro)) {
            aceitar(codigo, primeiro, ApiDeTeste.SENHA, 400);
        }

        // Cinco erros apagam o código: depois nem o certo vale.
        for (int i = 0; i < 4; i++) {
            aceitar(codigo, outro(segundo), ApiDeTeste.SENHA, 400);
        }
        aceitar(codigo, segundo, ApiDeTeste.SENHA, 400);
        assertThat(banco.queryForObject("select codigo_aceite_hash is null from usuario_convite where codigo_hash = ?", Boolean.class, hash(codigo)))
                .isTrue();

        // Código novo aceita.
        liberarReenvio(codigo);
        enviarCodigo(Map.of("codigo", codigo), 202);
        String terceiro = ApiDeTeste.codigoDeSeisDigitos(aguardarCodigo(email, 2));
        assertThat(ler(aceitar(codigo, terceiro, ApiDeTeste.SENHA, 200)).path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
    }

    @Test
    void dezErrosNoDiaTravamOEmailConvidadoSemMandarCodigoNemEmConviteNovo() throws Exception {
        JsonNode admin = api.novoTreinador();
        String email = ApiDeTeste.emailUnico("membro");
        String codigo = convidar(admin, email).path("codigo").asString();
        int pedidos = 0;
        for (int rodada = 0; rodada < 2; rodada++) {
            if (rodada > 0) {
                liberarReenvio(codigo);
            }
            enviarCodigo(Map.of("codigo", codigo), 202);
            String certo = ApiDeTeste.codigoDeSeisDigitos(aguardarCodigo(email, pedidos++));
            for (int i = 0; i < 5; i++) {
                aceitar(codigo, outro(certo), ApiDeTeste.SENHA, 400);
            }
        }
        // Teto do dia estourado: o pedido do código dá 429 próprio (a tela diz "tente amanhã") e nenhum e-mail sai, porque não valeria.
        liberarReenvio(codigo);
        MvcResult esgotado = enviarCodigo(Map.of("codigo", codigo), 429);
        assertThat(codigoDoErro(esgotado)).isEqualTo("CODIGO_LIMITE_DIARIO");
        assertThat(esgotado.getResponse().getHeader("Retry-After")).isNotBlank();

        // Convidar de novo o mesmo e-mail troca o convite, não o teto.
        String novo = convidar(admin, email).path("codigo").asString();
        assertThat(codigoDoErro(enviarCodigo(Map.of("codigo", novo), 429))).isEqualTo("CODIGO_LIMITE_DIARIO");
        aceitar(novo, "123456", ApiDeTeste.SENHA, 400);
        assertThat(codigosPara(email)).hasSize(pedidos);
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isZero();
    }

    @Test
    void cincoPedidosDeCodigoPorHoraParaOMesmoEmailDaConsultoria() throws Exception {
        JsonNode admin = api.novoTreinador();
        String email = ApiDeTeste.emailUnico("membro");
        String codigo = convidar(admin, email).path("codigo").asString();
        for (int i = 0; i < 5; i++) {
            if (i > 0) {
                liberarReenvio(codigo);
            }
            enviarCodigo(Map.of("codigo", codigo), 202);
            aguardarCodigo(email, i);
        }
        // O sexto na hora, mesmo passado o intervalo e mesmo num convite novo para o mesmo e-mail: 429 com Retry-After, sem e-mail.
        liberarReenvio(codigo);
        MvcResult limitado = enviarCodigo(Map.of("codigo", codigo), 429);
        assertThat(codigoDoErro(limitado)).isEqualTo("LOGIN_LIMITADO");
        assertThat(limitado.getResponse().getHeader("Retry-After")).isNotBlank();
        enviarCodigo(Map.of("codigo", convidar(admin, email).path("codigo").asString()), 429);
        assertThat(codigosPara(email)).hasSize(5);

        // Outro e-mail da mesma consultoria tem o seu balde.
        String outro = ApiDeTeste.emailUnico("outro");
        enviarCodigo(Map.of("codigo", convidar(admin, outro).path("codigo").asString()), 202);
        aguardarCodigo(outro, 0);
    }

    private JsonNode convidar(JsonNode login, String email) throws Exception {
        String perfil = api.get("/eu", login, 200).path("perfil").path("id").asString();
        return ler(mvc.perform(post("/usuarios/convites").header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nome", "Membro Fictício", "email", email, "perfilId", perfil))))
                .andExpect(status().isOk())
                // A resposta traz o código e o link: nunca em cache.
                .andExpect(r -> assertThat(r.getResponse().getHeader("Cache-Control")).contains("no-store")).andReturn());
    }

    private JsonNode consultar(String codigo) throws Exception {
        return ler(mvc.perform(post("/publico/convites-equipe/consultar").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("codigo", codigo))))
                .andExpect(status().isOk()).andReturn());
    }

    private MvcResult enviarCodigo(Map<String, String> corpo, int esperado) throws Exception {
        return mvc.perform(post("/publico/convites-equipe/enviar-codigo").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andExpect(status().is(esperado)).andReturn();
    }

    private MvcResult aceitar(String codigo, String codigoEmail, String senha, int esperado) throws Exception {
        Map<String, String> corpo = new HashMap<>(Map.of("codigo", codigo, "senha", senha));
        if (codigoEmail != null) {
            corpo.put("codigoEmail", codigoEmail);
        }
        return mvc.perform(post("/publico/convites-equipe/aceitar").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andExpect(status().is(esperado)).andReturn();
    }

    private static List<EnviadorDeEmail.Mensagem> codigosPara(String email) {
        return EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith(ASSUNTO_DO_CODIGO)).toList();
    }

    private static EnviadorDeEmail.Mensagem aguardarCodigo(String email, int antes) {
        await().pollDelay(Duration.ZERO).pollInterval(Duration.ofMillis(10)).atMost(Duration.ofSeconds(15))
                .until(() -> codigosPara(email).size() > antes);
        return codigosPara(email).getLast();
    }

    /** Volta o último envio em 2 minutos: o reenvio passa sem esperar o intervalo de verdade. */
    private void liberarReenvio(String codigo) {
        banco.update("update usuario_convite set codigo_aceite_enviado_em = now() - interval '2 minutes' where codigo_hash = ?", hash(codigo));
    }

    private static String hash(String codigo) {
        return br.com.treinos.api.security.OpaqueTokenGenerator.hash(codigo);
    }

    /** Um código de 6 dígitos diferente do certo. */
    private static String outro(String certo) {
        return "%06d".formatted((Integer.parseInt(certo) + 1) % 1_000_000);
    }

    private String codigoDoErro(MvcResult r) throws Exception {
        return ler(r).path("codigo").asString();
    }

    private JsonNode ler(MvcResult r) throws Exception {
        return api.ler(r);
    }

    private static String id(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }
}
