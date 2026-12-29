package br.com.treinos.api.versao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.versao.BloqueioDoAndroid.Regra;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Os três níveis do bloqueio do APK antigo e o registro da versão, pela API de verdade. Nomes e e-mails fictícios. */
@AutoConfigureMockMvc
class BloqueioDoAndroidIntegrationTest extends AbstractIntegrationTest {

    private static final String MINIMA = "202612010000";
    private static final String NAVEGADOR = "Esta versão do app não funciona mais. Abra overtraining.app no Chrome e entre com a mesma conta.";

    /** Cabeçalhos de cada app: cliente, user agent e versão. */
    private record App(String cliente, String agente, String versao) { }

    private static final App ANTIGO = new App("nativo", "okhttp/4.12.0", null);
    private static final App ABAIXO = new App("nativo", "okhttp/4.12.0", "android/202611300000/fp-antiga");
    private static final App ATUAL = new App("nativo", "okhttp/4.12.0", "android/202612020000/fp-nova");
    private static final App IPHONE = new App("nativo", "overtraining/12 CFNetwork/1498 Darwin/23.6.0", null);
    private static final App COMPUTADOR = new App("nativo", "OvertrainingDesktop/0.3.0", null);
    private static final App WEB = new App(null, "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile", null);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private BloqueioDoAndroid bloqueio;
    @Autowired private org.springframework.core.env.Environment ambiente;
    @Autowired @Qualifier("requestMappingHandlerMapping") private RequestMappingHandlerMapping rotas;

    private ApiDeTeste api;
    private String emailTreinador;
    private String emailAluno;
    private UUID alunoId;
    private JsonNode treinador;
    private JsonNode aluno;
    private String versaoId;
    private final ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        emailTreinador = ApiDeTeste.emailUnico("treinador");
        treinador = api.cadastrarTreinador(emailTreinador);
        alunoId = api.criarAluno(treinador, "Aluno Fictício");
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
        emailAluno = jdbc.queryForObject("select u.email from usuario u join aluno a on a.usuario_id = u.id where a.id = ?", String.class, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).path("treino").path("versaoId").asString();
    }

    @AfterEach
    void desligar() {
        nivel("", "todos");
    }

    private void nivel(String nivel, String para) {
        ReflectionTestUtils.setField(bloqueio, "regra", Regra.de(nivel, MINIMA, para, "", "", Instant.now()));
    }

    private MockHttpServletResponse chamar(App app, HttpMethod metodo, String caminho, JsonNode login, Object corpo) throws Exception {
        var req = MockMvcRequestBuilders.request(metodo, caminho).header("User-Agent", app.agente());
        if (app.cliente() != null) req.header("X-Treinos-Cliente", app.cliente());
        if (app.versao() != null) req.header(ClienteDoApp.HEADER, app.versao());
        if (login != null) req.header("Authorization", ApiDeTeste.bearer(login));
        if (corpo != null) req.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo));
        return mvc.perform(req).andReturn().getResponse();
    }

    private MockHttpServletResponse enviarArquivo(String metodo, String caminho) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.multipart(HttpMethod.valueOf(metodo), caminho)
                .file(new org.springframework.mock.web.MockMultipartFile("arquivo", "foto.jpg", "image/jpeg", new byte[] {1, 2, 3}))
                .header("User-Agent", ANTIGO.agente()).header("X-Treinos-Cliente", "nativo")
                .header("Authorization", ApiDeTeste.bearer(aluno))).andReturn().getResponse();
    }

    private JsonNode corpo(MockHttpServletResponse r) throws Exception {
        String texto = r.getContentAsString(StandardCharsets.UTF_8);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    private MockHttpServletResponse entrar(App app, String email) throws Exception {
        return chamar(app, HttpMethod.POST, "/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA));
    }

    private MockHttpServletResponse renovar(App app, String refresh) throws Exception {
        return chamar(app, HttpMethod.POST, "/auth/refresh", null, Map.of("refreshToken", refresh));
    }

    private void recusado(MockHttpServletResponse r, String codigo) throws Exception {
        assertThat(r.getStatus()).isEqualTo(403);
        assertThat(corpo(r).path("codigo").asString()).isEqualTo(codigo);
        assertThat(corpo(r).path("message").asString()).isEqualTo(NAVEGADOR);
    }

    private Map<String, Object> serie(LocalDate dia) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", UUID.randomUUID().toString());
        s.put("planoVersaoId", versaoId);
        s.put("sessaoUid", treino.sessaoUid().toString());
        s.put("exercicioUid", treino.exercicioUid().toString());
        s.put("serieUid", treino.wsUid().toString());
        s.put("data", dia.toString());
        s.put("carga", "50");
        s.put("repeticoes", 5);
        s.put("concluida", true);
        s.put("alteradoNoAparelhoEm", Instant.now().minusSeconds(3600).toString());
        return s;
    }

    @Test
    void semConfiguracaoNasceDesligado() {
        for (String chave : new String[] {"bloqueio", "versao-minima", "bloqueio-para", "apk-url", "aviso-push"}) {
            org.assertj.core.api.Assertions.assertThat(ambiente.getProperty("treinos.android." + chave)).as(chave).isEmpty();
        }
    }

    @Test
    void desligadoEAvisoNaoMudamNada() throws Exception {
        for (String n : new String[] {"", "AVISO"}) {
            nivel(n, "todos");
            for (App app : new App[] {ANTIGO, ABAIXO, ATUAL}) {
                assertThat(entrar(app, emailAluno).getStatus()).isEqualTo(200);
                assertThat(chamar(app, HttpMethod.GET, "/aluno/painel", aluno, null).getStatus()).isEqualTo(200);
                assertThat(chamar(app, HttpMethod.GET, "/alunos", treinador, null).getStatus()).isEqualTo(200);
            }
        }
    }

    /** Um caso por nível: cada um tem as suas contas e não esbarra no limite de 10 logins por conta. */
    @ParameterizedTest
    @ValueSource(strings = {"BLOQUEIO", "TOTAL"})
    void bloqueioRecusaEntrarELerSoNoAndroidAntigo(String n) throws Exception {
        nivel(n, "todos");
        for (App app : new App[] {ANTIGO, ABAIXO}) {
            recusado(entrar(app, emailAluno), "ACESSO_BLOQUEADO");
            recusado(entrar(app, emailTreinador), "ACESSO_BLOQUEADO");
            recusado(chamar(app, HttpMethod.GET, "/aluno/painel", aluno, null), "APP_DESATUALIZADO");
            recusado(chamar(app, HttpMethod.GET, "/alunos", treinador, null), "APP_DESATUALIZADO");
            recusado(chamar(app, HttpMethod.POST, "/alunos", treinador, Map.of("nome", "Outro")), "APP_DESATUALIZADO");
        }
        for (App app : new App[] {ATUAL, IPHONE, COMPUTADOR, WEB}) {
            assertThat(entrar(app, emailAluno).getStatus()).as("%s %s", n, app).isEqualTo(200);
            assertThat(entrar(app, emailTreinador).getStatus()).as("%s %s", n, app).isEqualTo(200);
            assertThat(chamar(app, HttpMethod.GET, "/aluno/painel", aluno, null).getStatus()).as("%s %s", n, app).isEqualTo(200);
            assertThat(chamar(app, HttpMethod.GET, "/alunos", treinador, null).getStatus()).as("%s %s", n, app).isEqualTo(200);
        }
    }

    @Test
    void senhaErradaContinuaDandoOMesmoErro() throws Exception {
        nivel("TOTAL", "todos");
        var r = chamar(ANTIGO, HttpMethod.POST, "/auth/login", null, Map.of("email", emailAluno, "senha", "senha-errada-1"));
        assertThat(r.getStatus()).isEqualTo(401);
    }

    /** Ficou sem internet com séries no aparelho e voltou depois do BLOQUEIO: renova, abre e envia; e a web mostra o treino e a série. */
    @Test
    void seriesPendentesChegamDepoisDoBloqueioEAWebMostra() throws Exception {
        nivel("BLOQUEIO", "todos");
        var renovada = renovar(ANTIGO, aluno.path("refreshToken").asString());
        assertThat(renovada.getStatus()).isEqualTo(200);
        JsonNode sessao = corpo(renovada);
        assertThat(chamar(ANTIGO, HttpMethod.GET, "/eu", sessao, null).getStatus()).isEqualTo(200);
        var envio = chamar(ANTIGO, HttpMethod.POST, "/aluno/execucoes/lote", sessao, Map.of("registros", List.of(serie(hoje))));
        assertThat(envio.getStatus()).isEqualTo(200);
        assertThat(corpo(envio).path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");

        recusado(entrar(ANTIGO, emailAluno), "ACESSO_BLOQUEADO");
        var web = entrar(WEB, emailAluno); // a mesma conta, no Chrome
        assertThat(web.getStatus()).isEqualTo(200);
        var painel = chamar(WEB, HttpMethod.GET, "/aluno/painel", corpo(web), null);
        assertThat(painel.getStatus()).isEqualTo(200);
        assertThat(corpo(painel).path("treino").path("versaoId").asString()).isEqualTo(versaoId);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId)).isEqualTo(1);
    }

    /**
     * Cada rota aberta existe e responde sem o código do bloqueio (corpo vazio: 400 ou 404 já provam que passou). O 415 não prova: o
     * Spring recusa o tipo antes dos interceptores, por isso as de arquivo vão como multipart.
     */
    @Test
    void todaRotaDeEnvioPassaNoBloqueio() throws Exception {
        nivel("BLOQUEIO", "todos");
        String id = UUID.randomUUID().toString();
        String[][] envio = {
                {"GET", "/eu"}, {"GET", "/termos"}, {"POST", "/termos/aceite"}, {"POST", "/aluno/execucoes/lote"},
                {"POST", "/aluno/mobilidade/registros"}, {"POST", "/aluno/agua"}, {"PUT", "/aluno/agua/preferencia"},
                {"POST", "/aluno/marcacoes-da-dieta"}, {"PUT", "/aluno/marcacoes-da-dieta/preferencia"},
                {"POST", "/aluno/sessoes-concluidas"}, {"PUT", "/aluno/sessoes-concluidas/" + id + "/midias/" + id},
                {"POST", "/aluno/sessoes-concluidas/" + id + "/midias/" + id + "/video/iniciar"},
                {"POST", "/aluno/sessoes-concluidas/" + id + "/midias/" + id + "/video/confirmar"},
                {"POST", "/aluno/notas-de-exercicio"}, {"POST", "/aluno/aparelhos"}, {"POST", "/aluno/cardios"},
                {"PUT", "/aluno/placas/" + id}, {"GET", "/aluno/atualizacao"}, {"GET", "/aluno/atualizacoes/" + id},
                {"POST", "/aluno/atualizacao/enviar"}, {"GET", "/aluno/fotos/configuracao"}, {"POST", "/aluno/fotos"},
                {"DELETE", "/aluno/fotos/" + id}, {"GET", "/aluno/anamnese"}, {"POST", "/aluno/anamnese/" + id + "/enviar"},
                {"GET", "/aluno/questionarios/imagens/" + id}, {"GET", "/aluno/coleta-de-avaliacao"}, {"POST", "/aluno/coleta-de-avaliacao/" + id + "/fotos"},
                {"DELETE", "/aluno/coleta-de-avaliacao/" + id + "/fotos/" + id}, {"POST", "/aluno/coleta-de-avaliacao/" + id + "/enviar"}, {"PUT", "/aluno/push-token"}, {"DELETE", "/aluno/push-token"}};
        assertThat(envio.length).as("rota nova na lista entra aqui").isEqualTo(VersaoDoAppInterceptor.PARA_ENVIAR.size());
        var padroes = rotas.getHandlerMethods().keySet().stream()
                .flatMap(m -> m.getPathPatternsCondition().getPatterns().stream().flatMap(p -> m.getMethodsCondition().getMethods().stream()
                        .map(v -> Map.entry(v.name(), p)))).toList();
        for (String[] rota : envio) {
            assertThat(padroes).as("%s %s existe", rota[0], rota[1]).anyMatch(e -> e.getKey().equals(rota[0])
                    && e.getValue().matches(org.springframework.http.server.PathContainer.parsePath(rota[1])));
            boolean arquivo = (rota[0].equals("POST") && rota[1].endsWith("/fotos")) || rota[1].endsWith("/midias/" + id);
            var r = arquivo ? enviarArquivo(rota[0], rota[1])
                    : chamar(ANTIGO, HttpMethod.valueOf(rota[0]), rota[1], aluno, "GET".equals(rota[0]) ? null : Map.of());
            assertThat(corpo(r).path("codigo").asString("")).as("%s %s", rota[0], rota[1]).isNotEqualTo("APP_DESATUALIZADO");
            assertThat(r.getStatus()).as("%s %s", rota[0], rota[1]).isNotIn(401, 403, 415).isLessThan(500);
        }
        assertThat(corpo(chamar(ANTIGO, HttpMethod.PUT, "/eu/push-token", treinador, Map.of())).path("codigo").asString(""))
                .isNotEqualTo("APP_DESATUALIZADO");
        for (String fechada : new String[] {"/aluno/painel", "/aluno/agua", "/aluno/sessoes-concluidas", "/aluno/notas-de-exercicio",
                "/aluno/cardios", "/aluno/atualizacoes", "/aluno/fotos/" + id}) {
            recusado(chamar(ANTIGO, HttpMethod.GET, fechada, aluno, null), "APP_DESATUALIZADO");
        }
    }

    /** TOTAL recusa a renovação sem gastar o refresh: baixar o nível devolve a sessão, com a fila do aparelho. */
    @Test
    void totalRecusaARenovacaoSemPerderASessao() throws Exception {
        String refresh = aluno.path("refreshToken").asString();
        nivel("TOTAL", "todos");
        recusado(renovar(ANTIGO, refresh), "ACESSO_BLOQUEADO");
        nivel("BLOQUEIO", "todos");
        var r = renovar(ANTIGO, refresh);
        assertThat(r.getStatus()).isEqualTo(200);
        nivel("TOTAL", "todos");
        assertThat(renovar(ATUAL, corpo(r).path("refreshToken").asString()).getStatus()).isEqualTo(200);
    }

    @Test
    void umaContaSo() throws Exception {
        nivel("BLOQUEIO", emailAluno);
        recusado(entrar(ANTIGO, emailAluno), "ACESSO_BLOQUEADO");
        recusado(chamar(ANTIGO, HttpMethod.GET, "/aluno/painel", aluno, null), "APP_DESATUALIZADO");
        assertThat(entrar(ANTIGO, emailTreinador).getStatus()).isEqualTo(200);
        assertThat(chamar(ANTIGO, HttpMethod.GET, "/alunos", treinador, null).getStatus()).isEqualTo(200);
    }

    @Test
    void registraAVersaoPorTipoSemGravarACadaChamadaESaiNaExportacao() throws Exception {
        String conta = "select count(*) from versao_do_app v join aluno a on a.usuario_id = v.usuario_id and a.consultoria_id = v.consultoria_id where a.id = ?";
        assertThat(jdbc.queryForObject(conta, Integer.class, alunoId)).as("cliente desconhecido não registra").isZero();
        chamar(ANTIGO, HttpMethod.GET, "/aluno/painel", aluno, null);
        String visto = "select v.visto_em from versao_do_app v join aluno a on a.usuario_id = v.usuario_id where a.id = ? and v.tipo = 'ANDROID'";
        Instant primeira = jdbc.queryForObject(visto, java.sql.Timestamp.class, alunoId).toInstant();
        chamar(ANTIGO, HttpMethod.GET, "/aluno/painel", aluno, null);
        assertThat(jdbc.queryForObject(visto, java.sql.Timestamp.class, alunoId).toInstant()).isEqualTo(primeira);

        chamar(ATUAL, HttpMethod.GET, "/aluno/painel", aluno, null);
        chamar(COMPUTADOR, HttpMethod.GET, "/aluno/painel", aluno, null);
        assertThat(jdbc.queryForList("select v.tipo || ' ' || coalesce(v.versao, '-') || ' ' || coalesce(v.runtime, '-') from versao_do_app v "
                + "join aluno a on a.usuario_id = v.usuario_id where a.id = ? order by v.tipo", String.class, alunoId))
                .containsExactly("ANDROID 202612020000 fp-nova", "COMPUTADOR 0.3.0 -");

        JsonNode exportado = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).path("versoesDoApp");
        assertThat(exportado.toString()).contains("202612020000").contains("COMPUTADOR").doesNotContain("fp-nova");

        UUID usuarioId = UUID.fromString(aluno.path("usuario").path("id").asString());
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício"), 200);
        assertThat(jdbc.queryForObject("select count(*) from versao_do_app where usuario_id = ?", Integer.class, usuarioId)).isZero();
    }

    /** Convite aceito no APK antigo: a conta nasce, o app recusa a sessão e a mesma senha entra pela web. */
    @Test
    void aFichaMostraOAppDoAluno() throws Exception {
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).has("appDoAluno")).as("sem registro").isFalse();

        chamar(ANTIGO, HttpMethod.GET, "/aluno/painel", aluno, null);
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).path("appDoAluno").path("situacao").asString()).isEqualTo("ANDROID_ANTIGO");

        nivel("", "todos");
        chamar(ABAIXO, HttpMethod.GET, "/aluno/painel", aluno, null);
        JsonNode app = api.get("/alunos/" + alunoId, treinador, 200).path("appDoAluno");
        assertThat(app.path("situacao").asString()).isEqualTo("DESATUALIZADO");
        assertThat(app.path("desde").asString()).isEqualTo("2026-11-30T00:00:00Z");

        // Passou para o navegador: vale o app usado por último, não a linha antiga do Android.
        chamar(new App(null, WEB.agente(), "web/202612020000"), HttpMethod.GET, "/aluno/painel", aluno, null);
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).path("appDoAluno").path("situacao").asString()).isEqualTo("ATUALIZADO");
    }

    @Test
    void conviteAceitoNoAntigoEntraPelaWeb() throws Exception {
        String codigo = api.post("/alunos/" + api.criarAluno(treinador, "Novo Fictício") + "/convite", treinador, null, 200).path("codigo").asString();
        String email = ApiDeTeste.emailUnico("aluno");
        nivel("BLOQUEIO", "todos");
        recusado(chamar(ANTIGO, HttpMethod.POST, "/publico/convites/aceitar", null,
                Map.of("codigo", codigo, "email", email, "senha", ApiDeTeste.SENHA)), "ACESSO_BLOQUEADO");
        assertThat(entrar(WEB, email).getStatus()).isEqualTo(200);
    }
}
