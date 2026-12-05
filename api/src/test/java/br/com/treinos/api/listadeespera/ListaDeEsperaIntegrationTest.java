package br.com.treinos.api.listadeespera;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.auth.SiteverifyFalso;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * {@code POST /publico/lista-de-espera} com o Turnstile ligado (siteverify de mentira) e os limites de produção (5 por IP em 10 min,
 * 3 por e-mail em 24 h). Cada teste usa o seu IP e e-mails únicos; todo POST leva o {@code Origin} da landing, para o CORS ser
 * conferido de verdade.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.turnstile.habilitado=true",
        "treinos.turnstile.site-key=1x00000000000000000000AA",
        "treinos.turnstile.segredo=1x0000000000000000000000000000000AA",
        "treinos.limites.lista-espera-ip=5",
        "treinos.limites.lista-espera-email-dia=3",
        "treinos.limites.verificacao-ip=3",
        // Tetos diários de e-mail são contadores globais do banco compartilhado: altos aqui, testados no ListaDeEsperaTest.
        "treinos.limites.lista-espera-aviso-dia=100000",
        "treinos.limites.lista-espera-confirmacao-dia=100000",
        "treinos.lista-de-espera.aviso-para=" + ListaDeEsperaIntegrationTest.AVISO,
        "treinos.lista-de-espera.comunidade-url=" + ListaDeEsperaIntegrationTest.COMUNIDADE})
class ListaDeEsperaIntegrationTest extends AbstractIntegrationTest {

    static final String AVISO = "aviso-lista@teste.local";
    static final String COMUNIDADE = "https://chat.whatsapp.com/ConviteFicticioDeTeste";
    private static final String OK_COM_LINK = "{\"ok\":true,\"comunidade\":\"" + COMUNIDADE + "\"}";
    private static final String CAMINHO = "/publico/lista-de-espera";
    private static final String WWW = "https://www.overtraining.app";
    private static final SiteverifyFalso FALSO = new SiteverifyFalso();

    @DynamicPropertySource
    static void siteverify(DynamicPropertyRegistry registry) {
        registry.add("treinos.turnstile.verify-url", FALSO::url);
    }

    @AfterAll
    static void descer() {
        FALSO.close();
    }

    @BeforeEach
    void provedorNoAr() {
        EmailDeTeste.FALHAR.set(false);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void envioValidoGravaNormalizadoAvisaConfirmaEDevolve201ComOLinkECorsSoDoWwwSemCookie() throws Exception {
        String email = ApiDeTeste.emailUnico("Lista-Valido");
        Map<String, Object> corpo = corpo(email, "(45) 99999-9999", SiteverifyFalso.WWW);
        corpo.put("nome", "  Marina Duarte  ");
        corpo.put("origem", Map.of("utm_source", "instagram", "utm_medium", "bio", "utm_campaign", "pre",
                "utm_term", "ignorado", "utm_content", "x".repeat(101), "referrer", "https://busca.example/"));
        MvcResult r = enviar(corpo, "203.0.113.1", 201);
        assertThat(json.readTree(r.getResponse().getContentAsString())).isEqualTo(json.readTree(OK_COM_LINK));
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo(WWW);
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Credentials")).isNull();
        assertThat(r.getResponse().getHeader("Set-Cookie")).isNull();
        assertThat(FALSO.chamadas().getLast()).containsEntry("remoteip", "203.0.113.1");

        Map<String, Object> linha = linha(email);
        assertThat(linha).containsEntry("nome", "Marina Duarte").containsEntry("email", email.toLowerCase(Locale.ROOT))
                .containsEntry("whatsapp", "5545999999999").containsEntry("alunos", 28).containsEntry("situacao", "NOVO")
                .containsEntry("utm_source", "instagram").containsEntry("utm_campaign", "pre")
                .containsEntry("referrer", "https://busca.example/").containsEntry("consentimento_versao", "landing-2026-12-05");
        assertThat(linha.get("utm_content")).as("UTM acima de 100 caracteres é descartado").isNull();
        assertThat(linha.get("consentimento_em")).isNotNull();

        EnviadorDeEmail.Mensagem aviso = aguardarAviso(email);
        assertThat(aviso.texto()).contains("Marina Duarte").contains("+5545999999999").contains("instagram");

        EnviadorDeEmail.Mensagem confirmacao = aguardarConfirmacao(email);
        assertThat(confirmacao.assunto()).isEqualTo("Você está na lista do Overtraining");
        assertThat(confirmacao.html()).contains("Oi, Marina!").contains("href=\"" + COMUNIDADE + "\"")
                .contains("Entrar na comunidade no WhatsApp").doesNotContain("Duarte");
        assertThat(confirmacao.texto()).contains("Oi, Marina!").contains(COMUNIDADE);
    }

    @Test
    void nomeComHtmlChegaEscapadoNaConfirmacao() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-escape");
        Map<String, Object> corpo = corpo(email, "45999999999", SiteverifyFalso.WWW);
        corpo.put("nome", "<img>Fulano\" Exemplo");
        enviar(corpo, "203.0.113.43", 201);
        String html = aguardarConfirmacao(email).html();
        assertThat(html).contains("Oi, &lt;img&gt;Fulano&quot;!").doesNotContain("<img>");
    }

    @Test
    void falhaDoProvedorNaoDesfazOCadastroNemMudaO201() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-falha");
        EmailDeTeste.FALHAR.set(true);
        try {
            MvcResult r = enviar(corpo(email, "45999999999", SiteverifyFalso.WWW), "203.0.113.44", 201);
            assertThat(json.readTree(r.getResponse().getContentAsString())).isEqualTo(json.readTree(OK_COM_LINK));
            assertThat(linhas(email)).isOne();
            await().during(Duration.ofMillis(500)).atMost(Duration.ofSeconds(2)).until(() -> EmailDeTeste.para(email).isEmpty());
        } finally {
            EmailDeTeste.FALHAR.set(false);
        }
    }

    @Test
    void emailRepetidoAtualizaSemRevelarEAvisaSoUmaVez() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-repetido");
        enviar(corpo(email, "45999999999", SiteverifyFalso.WWW), "203.0.113.2", 201);
        aguardarAviso(email);
        Map<String, Object> outro = corpo(email.toUpperCase(Locale.ROOT), "45988887777", SiteverifyFalso.WWW);
        outro.put("alunos", 40);
        aguardarConfirmacao(email);
        MvcResult r = enviar(outro, "203.0.113.2", 201);
        assertThat(json.readTree(r.getResponse().getContentAsString())).isEqualTo(json.readTree(OK_COM_LINK));
        assertThat(banco.queryForObject("select count(*) from lista_de_espera where lower(email) = lower(?)", Integer.class, email))
                .isEqualTo(1);
        assertThat(linha(email)).containsEntry("alunos", 40).containsEntry("whatsapp", "5545988887777");
        await().during(Duration.ofMillis(300)).atMost(Duration.ofSeconds(2))
                .until(() -> avisos(email).size() == 1 && EmailDeTeste.para(email).size() == 1);
    }

    @Test
    void tokenAusenteRecusadoDeOutroHostnameOuOutraAcaoDa403ESemGravar() throws Exception {
        int n = 0;
        for (String token : new String[]{null, SiteverifyFalso.RUIM, SiteverifyFalso.OK, SiteverifyFalso.WWW_OUTRA_ACAO}) {
            String email = ApiDeTeste.emailUnico("lista-token");
            enviar(corpo(email, "45999999999", token), "203.0.113.3" + n++, 403);
            assertThat(linhas(email)).as("token %s", token).isZero();
            assertThat(EmailDeTeste.para(email)).as("token %s", token).isEmpty();
        }
    }

    @Test
    void falhasDaLandingNaoBloqueiamOLoginDoMesmoIpENemOContrario() throws Exception {
        String ip = "203.0.113.40";
        for (int i = 0; i < 3; i++) {
            enviar(corpo(ApiDeTeste.emailUnico("lista-balde"), "45999999999", SiteverifyFalso.RUIM), ip, 403);
        }
        enviar(corpo(ApiDeTeste.emailUnico("lista-balde"), "45999999999", SiteverifyFalso.WWW), ip, 429);
        login(ip, SiteverifyFalso.OK).andExpect(status().isUnauthorized());

        String outro = "203.0.113.41";
        for (int i = 0; i < 3; i++) {
            login(outro, SiteverifyFalso.RUIM).andExpect(status().isBadRequest());
        }
        login(outro, SiteverifyFalso.OK).andExpect(status().isTooManyRequests());
        enviar(corpo(ApiDeTeste.emailUnico("lista-balde"), "45999999999", SiteverifyFalso.WWW), outro, 201);
    }

    private org.springframework.test.web.servlet.ResultActions login(String ip, String token) throws Exception {
        Map<String, Object> login = Map.of("email", ApiDeTeste.emailUnico("login-balde"), "senha", "qualquer-senha",
                "turnstileToken", token);
        return mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").with(ip(ip))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(login)));
    }

    @Test
    void quemPediuParaSairNaoEAlteradoPorUmNovoEnvioComOMesmoEmail() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-removido");
        enviar(corpo(email, "45999999999", SiteverifyFalso.WWW), "203.0.113.42", 201);
        aguardarAviso(email);
        banco.update("update lista_de_espera set situacao = 'REMOVIDO', consentimento_em = now() - interval '2 days', "
                + "atualizado_em = now() - interval '2 days' where lower(email) = lower(?)", email);
        Map<String, Object> antes = linha(email);

        Map<String, Object> outro = corpo(email, "45988887777", SiteverifyFalso.WWW);
        outro.put("nome", "Outra Pessoa");
        MvcResult r = enviar(outro, "203.0.113.42", 201);
        assertThat(json.readTree(r.getResponse().getContentAsString())).isEqualTo(json.readTree(OK_COM_LINK));
        assertThat(linha(email)).isEqualTo(antes);
        await().during(Duration.ofMillis(300)).atMost(Duration.ofSeconds(2)).until(() -> avisos(email).size() == 1);
    }

    @Test
    void tokenDaLandingNaoValeNoLoginDoApp() throws Exception {
        Map<String, Object> login = Map.of("email", ApiDeTeste.emailUnico("login-www"), "senha", "qualquer-senha",
                "turnstileToken", SiteverifyFalso.WWW);
        MvcResult r = mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").with(req -> {
            req.setRemoteAddr("203.0.113.4");
            return req;
        }).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(login))).andExpect(status().isBadRequest()).andReturn();
        assertThat(json.readTree(r.getResponse().getContentAsString()).path("codigo").asString()).isEqualTo("VERIFICACAO_HUMANA");
    }

    @Test
    void iscaPreenchidaDevolve201SemGravarNemChamarACloudflare() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-isca");
        Map<String, Object> corpo = corpo(email, "45999999999", SiteverifyFalso.WWW);
        corpo.put("site", "https://spam.example");
        int chamadas = FALSO.chamadas().size();
        MvcResult r = enviar(corpo, "203.0.113.5", 201);
        assertThat(r.getResponse().getContentAsString()).as("a isca não leva o link").isEqualTo("{\"ok\":true}");
        assertThat(linhas(email)).isZero();
        assertThat(FALSO.chamadas()).hasSize(chamadas);
    }

    @Test
    void tresFormatosDeWhatsappGravamOMesmoNumero() throws Exception {
        for (String formato : List.of("(45) 99999-9999", "+55 45 99999-9999", "5545999999999")) {
            String email = ApiDeTeste.emailUnico("lista-whats");
            enviar(corpo(email, formato, SiteverifyFalso.WWW), "203.0.113.6", 201);
            assertThat(linha(email)).as(formato).containsEntry("whatsapp", "5545999999999");
        }
    }

    @Test
    void camposInvalidosDao400ComAsMensagensPorCampo() throws Exception {
        Map<String, Object> corpo = corpo("sem-arroba", "123", SiteverifyFalso.WWW);
        corpo.put("nome", " M ");
        corpo.put("alunos", 28.5);
        corpo.put("consentimento", false);
        MvcResult r = enviar(corpo, "203.0.113.7", 400);
        JsonNode erros = json.readTree(r.getResponse().getContentAsString()).path("erros");
        assertThat(erros.propertyNames()).containsExactlyInAnyOrder("nome", "whatsapp", "email", "alunos", "consentimento");
        assertThat(erros.path("whatsapp").asString()).isEqualTo("Informe o WhatsApp com DDD.");
        assertThat(r.getResponse().getContentAsString()).doesNotContain("sem-arroba");

        Map<String, Object> muitos = corpo(ApiDeTeste.emailUnico("lista-5001"), "45999999999", SiteverifyFalso.WWW);
        muitos.put("alunos", 5001);
        assertThat(json.readTree(enviar(muitos, "203.0.113.7", 400).getResponse().getContentAsString()).path("erros")
                .propertyNames()).containsExactly("alunos");

        // Caractere de controle (o caractere nulo, que o Postgres recusa): erro no campo, nunca 500; na origem, só descartado.
        Map<String, Object> controle = corpo(ApiDeTeste.emailUnico("lista-controle"), "45999999999", SiteverifyFalso.WWW);
        controle.put("nome", "Mari\u0000na");
        assertThat(json.readTree(enviar(controle, "203.0.113.7", 400).getResponse().getContentAsString()).path("erros")
                .propertyNames()).containsExactly("nome");
        String email = ApiDeTeste.emailUnico("lista-origem-controle");
        Map<String, Object> origem = corpo(email, "45999999999", SiteverifyFalso.WWW);
        origem.put("origem", Map.of("utm_source", "insta\u0000gram"));
        enviar(origem, "203.0.113.11", 201);
        assertThat(linha(email).get("utm_source")).isNull();
    }

    @Test
    void corpoQueNaoEJsonDa415EAcimaDe4KbERecusado() throws Exception {
        mvc.perform(post(CAMINHO).header("Origin", WWW).with(ip("203.0.113.8")).contentType(MediaType.TEXT_PLAIN).content("nome=x"))
                .andExpect(status().isUnsupportedMediaType());
        Map<String, Object> grande = corpo(ApiDeTeste.emailUnico("lista-grande"), "45999999999", SiteverifyFalso.WWW);
        grande.put("nome", "x".repeat(4200));
        enviar(grande, "203.0.113.8", 413);
        mvc.perform(post(CAMINHO).header("Origin", WWW).with(ip("203.0.113.8")).contentType(MediaType.APPLICATION_JSON).content("{nao"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void preflightDoWwwPassaEDeOutraOrigemERecusado() throws Exception {
        MvcResult ok = mvc.perform(options(CAMINHO).header("Origin", WWW).header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "Content-Type")).andExpect(status().isOk()).andReturn();
        assertThat(ok.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo(WWW);
        assertThat(ok.getResponse().getHeader("Access-Control-Allow-Methods")).contains("POST");
        assertThat(ok.getResponse().getHeader("Access-Control-Allow-Credentials")).isNull();

        mvc.perform(options(CAMINHO).header("Origin", "https://site-alheio.example").header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "Content-Type")).andExpect(status().isForbidden());
        // O app (CORS_ALLOWED_ORIGINS) não ganha esta rota, e o www não ganha as outras.
        mvc.perform(options(CAMINHO).header("Origin", "http://localhost:8081").header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
        mvc.perform(options("/auth/login").header("Origin", WWW).header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isForbidden());
    }

    @Test
    void sextoEnvioDoMesmoIpRecebe429ComRetryAfter() throws Exception {
        String ip = "203.0.113.9";
        for (int i = 0; i < 5; i++) {
            enviar(corpo(ApiDeTeste.emailUnico("lista-ip"), "45999999999", SiteverifyFalso.WWW), ip, 201);
        }
        MvcResult r = enviar(corpo(ApiDeTeste.emailUnico("lista-ip"), "45999999999", SiteverifyFalso.WWW), ip, 429);
        assertThat(r.getResponse().getHeader("Retry-After")).isNotBlank();
        assertThat(r.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo(WWW);
    }

    @Test
    void quartoEnvioDoMesmoEmailNoDiaRecebe429() throws Exception {
        String email = ApiDeTeste.emailUnico("lista-email-dia");
        for (int i = 0; i < 3; i++) {
            enviar(corpo(email, "45999999999", SiteverifyFalso.WWW), "203.0.113." + (20 + i), 201);
        }
        assertThat(enviar(corpo(email, "45999999999", SiteverifyFalso.WWW), "203.0.113.23", 429).getResponse()
                .getHeader("Retry-After")).isNotBlank();
    }

    @Test
    void limpezaApagaQuemEstaParadoHaMaisDe12Meses() throws Exception {
        String velho = ApiDeTeste.emailUnico("lista-velho");
        String novo = ApiDeTeste.emailUnico("lista-recente");
        enviar(corpo(velho, "45999999999", SiteverifyFalso.WWW), "203.0.113.10", 201);
        enviar(corpo(novo, "45999999999", SiteverifyFalso.WWW), "203.0.113.10", 201);
        banco.update("update lista_de_espera set atualizado_em = now() - interval '12 months 1 day' where email = ?", velho);
        listaDeEspera.limparDiariamente();
        assertThat(linhas(velho)).isZero();
        assertThat(linhas(novo)).isEqualTo(1);
    }

    @Autowired private ListaDeEspera listaDeEspera;

    private static Map<String, Object> corpo(String email, String whatsapp, String token) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", "Pessoa de Teste");
        corpo.put("whatsapp", whatsapp);
        corpo.put("email", email);
        corpo.put("alunos", 28);
        corpo.put("consentimento", true);
        if (token != null) {
            corpo.put("turnstileToken", token);
        }
        corpo.put("origem", Map.of());
        corpo.put("site", "");
        return corpo;
    }

    private MvcResult enviar(Object corpo, String ip, int esperado) throws Exception {
        return mvc.perform(post(CAMINHO).header("Origin", WWW).with(ip(ip)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(corpo))).andExpect(status().is(esperado)).andReturn();
    }

    private static org.springframework.test.web.servlet.request.RequestPostProcessor ip(String ip) {
        return req -> {
            req.setRemoteAddr(ip);
            return req;
        };
    }

    private Map<String, Object> linha(String email) {
        return banco.queryForMap("select * from lista_de_espera where lower(email) = lower(?)", email);
    }

    private int linhas(String email) {
        return banco.queryForObject("select count(*) from lista_de_espera where lower(email) = lower(?)", Integer.class, email);
    }

    private static List<EnviadorDeEmail.Mensagem> avisos(String email) {
        return EmailDeTeste.para(AVISO).stream().filter(m -> m.texto().contains(email.toLowerCase(Locale.ROOT))).toList();
    }

    private static EnviadorDeEmail.Mensagem aguardarConfirmacao(String email) {
        await("confirmação para quem entrou").atMost(Duration.ofSeconds(10)).until(() -> !EmailDeTeste.para(email).isEmpty());
        return EmailDeTeste.para(email).getFirst();
    }

    private static EnviadorDeEmail.Mensagem aguardarAviso(String email) {
        await("aviso de cadastro novo").atMost(Duration.ofSeconds(10)).until(() -> !avisos(email).isEmpty());
        return avisos(email).getFirst();
    }
}
