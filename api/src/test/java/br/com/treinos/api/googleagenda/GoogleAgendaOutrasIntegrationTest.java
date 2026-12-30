package br.com.treinos.api.googleagenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * "Mostrar minhas outras agendas", só leitura, contra o Google de mentira: quem pode ligar (lista de consultorias), o pedido dos
 * dois escopos e o que foi concedido, só agendas da própria pessoa, só as escolhidas, só quem conectou vê, nada gravado nem em
 * log, e desligar ou desconectar apaga na hora. Só dados fictícios.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class GoogleAgendaOutrasIntegrationTest extends AbstractIntegrationTest {

    private static final GoogleDeMentira GOOGLE = new GoogleDeMentira();
    private static final String PRINCIPAL = "conta.ficticia@exemplo.test";
    private static final String TRABALHO = "trabalho-ficticio@group.calendar.google.com";
    private static final String DE_OUTRA_PESSOA = "colega.ficticio@exemplo.test";
    private static final String TITULO = "Dentista fictício";
    private static final String PERIODO = "/agenda/google/outras/eventos?de=2030-03-01&ate=2030-03-31";
    private static final String CONCEDIDOS = String.join(" ", GoogleCliente.ESCOPO, GoogleCliente.ESCOPO_LISTA,
            GoogleCliente.ESCOPO_EVENTOS_PROPRIOS);

    @DynamicPropertySource
    static void googleDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.google-agenda.token-url", () -> GOOGLE.endereco("/token"));
        registry.add("treinos.google-agenda.revogacao-url", () -> GOOGLE.endereco("/revoke"));
        registry.add("treinos.google-agenda.api-url", () -> GOOGLE.endereco("/calendar/v3"));
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private GoogleAgendaSincronizacao job;
    @MockitoBean private GoogleAgendaOutrasProperties lista;

    private final Set<UUID> liberadas = ConcurrentHashMap.newKeySet();
    private final List<UUID> consultorias = new ArrayList<>();
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        GOOGLE.zerar();
        liberadas.clear();
        when(lista.liberadaPara(any())).thenAnswer(chamada -> liberadas.contains(chamada.<UUID>getArgument(0)));
        api = new ApiDeTeste(mvc, json);
        admin = novoTreinador();
        liberadas.add(consultoriaDe(admin));
        minhasAgendas();
    }

    @AfterEach
    void limpar() {
        consultorias.forEach(c -> banco.update("delete from google_agenda_conexao where consultoria_id = ?", c));
    }

    // ---- auxiliares ----

    private JsonNode novoTreinador() throws Exception {
        JsonNode login = api.novoTreinador();
        consultorias.add(consultoriaDe(login));
        return login;
    }

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuarioId(login));
    }

    private JsonNode outroMembro() throws Exception {
        String perfilId = api.get("/eu", admin, 200).path("perfil").path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilId), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private ObjectNode agenda(String id, String nome, String papel) {
        return json.createObjectNode().put("id", id).put("summary", nome).put("accessRole", papel)
                .put("backgroundColor", "#9fe1e7");
    }

    private void minhasAgendas() {
        GOOGLE.agendas.add(agenda(PRINCIPAL, PRINCIPAL, "owner"));
        GOOGLE.agendas.add(agenda(TRABALHO, "Trabalho fictício", "owner"));
        GOOGLE.agendas.add(agenda(DE_OUTRA_PESSOA, "Do colega", "reader"));
    }

    private void evento(String agenda, String id, String titulo, Map<String, String> inicio, Map<String, String> fim) {
        ObjectNode e = json.createObjectNode().put("id", id).put("summary", titulo)
                .put("htmlLink", "https://www.google.com/calendar/event?eid=" + id);
        e.set("start", json.valueToTree(inicio));
        e.set("end", json.valueToTree(fim));
        GOOGLE.noGoogle(agenda, e, Instant.now());
    }

    private String autorizacao(JsonNode login, String caminho) throws Exception {
        return URLDecoder.decode(api.post(caminho, login, Map.of(), 200).path("url").asString(), StandardCharsets.UTF_8);
    }

    private static String estadoDe(String url) {
        return url.substring(url.indexOf("&state=") + "&state=".length());
    }

    private JsonNode concluir(JsonNode login, String estado, int status) throws Exception {
        return api.post("/agenda/google/conexao", login, Map.of("codigo", "codigo-ficticio", "estado", estado), status);
    }

    private void conectar(JsonNode login) throws Exception {
        GOOGLE.escopo = GoogleCliente.ESCOPO;
        concluir(login, estadoDe(autorizacao(login, "/agenda/google/autorizacao")), 200);
        // A "Overtraining" criada também é da pessoa e vem no calendarList.
        GOOGLE.agendas.add(agenda(conexao(login).get("agenda_id").toString(), "Overtraining", "owner"));
    }

    private void ligar(JsonNode login) throws Exception {
        conectar(login);
        String url = autorizacao(login, "/agenda/google/outras/autorizacao");
        GOOGLE.escopo = CONCEDIDOS;
        assertThat(concluir(login, estadoDe(url), 200).path("outrasAgendas").path("ligadas").asBoolean()).isTrue();
    }

    private Map<String, Object> conexao(JsonNode login) {
        return banco.queryForMap("select * from google_agenda_conexao where usuario_id = ?::uuid", usuarioId(login));
    }

    private String idDe(JsonNode login, String nome) throws Exception {
        for (JsonNode a : api.get("/agenda/google/outras/agendas", login, 200)) {
            if (a.path("nome").asString().equals(nome)) {
                return a.path("id").asString();
            }
        }
        throw new AssertionError("agenda ausente: " + nome);
    }

    private void escolher(JsonNode login, String... ids) throws Exception {
        api.put("/agenda/google/outras/agendas", login, Map.of("escolhidas", List.of(ids)), 200);
    }

    private static void recusa(JsonNode resposta, String codigo) {
        assertThat(resposta.path("codigo").asString()).isEqualTo(codigo);
    }

    private void naoGuardaNada(JsonNode login) {
        Map<String, Object> linha = conexao(login);
        assertThat(linha.get("outras_token_cifrado")).isNull();
        assertThat(linha.get("outras_agendas")).isNull();
    }

    private void todasAsRotas(JsonNode login, int status, String codigo) throws Exception {
        recusa(api.post("/agenda/google/outras/autorizacao", login, Map.of(), status), codigo);
        recusa(api.get("/agenda/google/outras/agendas", login, status), codigo);
        recusa(api.put("/agenda/google/outras/agendas", login, Map.of("escolhidas", List.of()), status), codigo);
        recusa(api.get(PERIODO, login, status), codigo);
    }

    // ---- testes ----

    @Test
    void foraDaListaNaoApareceENadaNovoEPedidoAoGoogle() throws Exception {
        liberadas.clear();

        assertThat(api.get("/agenda/google", admin, 200).path("outrasAgendas").isObject()).isFalse();
        String url = autorizacao(admin, "/agenda/google/autorizacao");
        assertThat(url).contains("scope=" + GoogleCliente.ESCOPO + "&").doesNotContain("calendarlist", "events.owned",
                "include_granted_scopes");
        concluir(admin, estadoDe(url), 200);
        assertThat(api.get("/agenda/google", admin, 200).path("outrasAgendas").isObject()).isFalse();
        GOOGLE.chamadas.clear();

        todasAsRotas(admin, 503, "GOOGLE_AGENDA_OUTRAS_INDISPONIVEL");
        recusa(api.delete("/agenda/google/outras", admin, 503), "GOOGLE_AGENDA_OUTRAS_INDISPONIVEL");
        assertThat(GOOGLE.chamadas).isEmpty();
    }

    @Test
    void ligaEscolheEMostraSoOQueFoiEscolhidoSemGravarNada(CapturedOutput saida) throws Exception {
        assertThat(api.get("/agenda/google", admin, 200).path("outrasAgendas").path("ligadas").asBoolean(true)).isFalse();
        recusa(api.post("/agenda/google/outras/autorizacao", admin, Map.of(), 409), "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO");
        conectar(admin);
        Object tokenDaIdaEVolta = conexao(admin).get("token_cifrado");

        String url = autorizacao(admin, "/agenda/google/outras/autorizacao");
        assertThat(url).contains("scope=" + GoogleCliente.ESCOPO_LISTA + " " + GoogleCliente.ESCOPO_EVENTOS_PROPRIOS + "&",
                "include_granted_scopes=true", "access_type=offline", "prompt=consent");
        GOOGLE.escopo = CONCEDIDOS;
        concluir(admin, estadoDe(url), 200);
        assertThat(conexao(admin).get("token_cifrado")).isEqualTo(tokenDaIdaEVolta);
        assertThat(conexao(admin).get("outras_token_cifrado").toString()).doesNotContain("renovacao-ficticia");

        // Só as da pessoa, sem a "Overtraining", nenhuma marcada; o nome da principal é o e-mail e não aparece.
        JsonNode agendas = api.get("/agenda/google/outras/agendas", admin, 200);
        assertThat(agendas.findValuesAsString("nome")).containsExactly("Agenda principal", "Trabalho fictício");
        assertThat(agendas.toString()).doesNotContain(PRINCIPAL, TRABALHO, "\"escolhida\":true");
        assertThat(GOOGLE.chamadas("GET", "/calendarList").getFirst().consulta()).contains("minAccessRole=owner");

        evento(PRINCIPAL, "e1", TITULO, Map.of("dateTime", "2030-03-10T12:00:00-03:00"),
                Map.of("dateTime", "2030-03-10T13:00:00-03:00"));
        evento(PRINCIPAL, "e2", "Feriado fictício", Map.of("date", "2030-03-11"), Map.of("date", "2030-03-12"));
        evento(TRABALHO, "t1", "Reunião não escolhida", Map.of("date", "2030-03-13"), Map.of("date", "2030-03-14"));
        assertThat(api.get(PERIODO, admin, 200).path("eventos")).isEmpty();
        recusa(api.put("/agenda/google/outras/agendas", admin, Map.of("escolhidas", List.of("inventada")), 400),
                "GOOGLE_AGENDA_OUTRAS_DESCONHECIDA");
        escolher(admin, idDe(admin, "Agenda principal"));

        GOOGLE.chamadas.clear();
        JsonNode resposta = api.get(PERIODO, admin, 200);
        assertThat(resposta.path("incompleto").asBoolean(true)).isFalse();
        assertThat(resposta.path("eventos").findValuesAsString("titulo")).containsExactly(TITULO, "Feriado fictício");
        JsonNode primeiro = resposta.path("eventos").get(0);
        assertThat(primeiro.path("inicio").asString()).isEqualTo("2030-03-10T15:00:00Z");
        assertThat(primeiro.path("fim").asString()).isEqualTo("2030-03-10T16:00:00Z");
        assertThat(primeiro.path("diaInteiro").asBoolean()).isFalse();
        assertThat(primeiro.path("agenda").asString()).isEqualTo("Agenda principal");
        assertThat(primeiro.path("cor").asString()).isEqualTo("#9fe1e7");
        assertThat(primeiro.path("link").asString()).isEqualTo("https://www.google.com/calendar/event?eid=e1");
        assertThat(resposta.path("eventos").get(1).path("inicio").asString()).isEqualTo("2030-03-11");
        assertThat(resposta.path("eventos").get(1).path("diaInteiro").asBoolean()).isTrue();
        assertThat(GOOGLE.chamadas("GET", "/events")).singleElement().satisfies(c -> {
            assertThat(c.caminho()).contains(PRINCIPAL);
            assertThat(URLDecoder.decode(c.consulta(), StandardCharsets.UTF_8))
                    .contains("singleEvents=true", "timeMin=2030-03-01T03:00:00Z", "timeMax=2030-04-01T03:00:00Z")
                    .doesNotContain("attendees", "description", "location", "creator", "organizer");
        });

        // Um minuto de memória: repetir não chama o Google.
        int chamadas = GOOGLE.chamadas.size();
        api.get(PERIODO, admin, 200);
        assertThat(GOOGLE.chamadas).hasSize(chamadas);
        recusa(api.get("/agenda/google/outras/eventos?de=2030-03-01&ate=2030-05-02", admin, 400), "PERIODO_INVALIDO");

        assertThat(conexao(admin).toString()).doesNotContain(PRINCIPAL, "principal", TITULO);
        assertThat(banco.queryForList("select * from auditoria where consultoria_id = ?", consultoriaDe(admin)).toString())
                .contains("Ligou as outras agendas do Google.").doesNotContain(PRINCIPAL, TITULO, "Trabalho fictício");
        assertThat(saida.getAll()).doesNotContain(PRINCIPAL, TITULO, "Trabalho fictício", "renovacao-ficticia",
                "acesso-ficticio");
    }

    @Test
    void permissaoDesmarcadaOuOutraContaNaoLigamNemDerrubamAConexao() throws Exception {
        conectar(admin);
        String estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        GOOGLE.escopo = GoogleCliente.ESCOPO + " " + GoogleCliente.ESCOPO_LISTA;
        recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_OUTRAS_SEM_PERMISSAO");
        naoGuardaNada(admin);

        estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        GOOGLE.escopo = CONCEDIDOS;
        GOOGLE.agendaSumiu = true;
        recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_OUTRAS_OUTRA_CONTA");
        naoGuardaNada(admin);

        // Revogar qualquer um dos tokens derrubaria a concessão inteira.
        assertThat(GOOGLE.chamadas("POST", "/revoke")).isEmpty();
        assertThat(api.get("/agenda/google", admin, 200).path("situacao").asString()).isEqualTo("CONECTADA");
    }

    @Test
    void soQuemConectouVeNemAEquipeNemOutraConsultoria() throws Exception {
        ligar(admin);
        escolher(admin, idDe(admin, "Agenda principal"));
        evento(PRINCIPAL, "e1", TITULO, Map.of("date", "2030-03-10"), Map.of("date", "2030-03-11"));
        assertThat(api.get(PERIODO, admin, 200).toString()).contains(TITULO);
        // Um item que não chegou ao Google não derruba a leitura: a conta segue ligada.
        banco.update("update google_agenda_conexao set erro = 'FALHA_NO_ENVIO' where usuario_id = ?::uuid", usuarioId(admin));
        api.get("/agenda/google/outras/agendas", admin, 200);

        JsonNode membro = outroMembro();
        JsonNode outraConsultoria = novoTreinador();
        liberadas.add(consultoriaDe(outraConsultoria));
        for (JsonNode outro : new JsonNode[]{membro, outraConsultoria}) {
            recusa(api.get(PERIODO, outro, 409), "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO");
            recusa(api.get("/agenda/google/outras/agendas", outro, 409), "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO");
            assertThat(api.get("/agenda/google", outro, 200).path("outrasAgendas").path("ligadas").asBoolean(true)).isFalse();
        }
        // Conectado, mas sem ligar a opção, o colega continua sem nada de ninguém.
        conectar(membro);
        recusa(api.get(PERIODO, membro, 409), "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
        // E desligar o dele não toca no do admin.
        api.delete("/agenda/google/outras", membro, 204);
        assertThat(api.get(PERIODO, admin, 200).toString()).contains(TITULO);
    }

    @Test
    void desligarEDesconectarApagamNaHoraMesmoComOGoogleFora() throws Exception {
        ligar(admin);
        escolher(admin, idDe(admin, "Agenda principal"));
        api.get(PERIODO, admin, 200);
        GOOGLE.fora = true;

        api.delete("/agenda/google/outras", admin, 204);
        naoGuardaNada(admin);
        recusa(api.get(PERIODO, admin, 409), "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
        assertThat(api.get("/agenda/google", admin, 200).path("situacao").asString()).isEqualTo("CONECTADA");

        GOOGLE.fora = false;
        String estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        GOOGLE.escopo = CONCEDIDOS;
        concluir(admin, estado, 200);
        escolher(admin, idDe(admin, "Agenda principal"));
        api.get(PERIODO, admin, 200);
        GOOGLE.fora = true;

        api.delete("/agenda/google/conexao", admin, 204);
        naoGuardaNada(admin);
        recusa(api.get(PERIODO, admin, 409), "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO");
    }

    @Test
    void desconectarRevogaOsDoisTokens() throws Exception {
        ligar(admin);
        api.delete("/agenda/google/conexao", admin, 204);

        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(2);
        assertThat(banco.queryForObject("select count(*) from google_agenda_conexao where usuario_id = ?::uuid",
                Integer.class, usuarioId(admin))).isZero();
    }

    @Test
    void saiuDaListaNaoConcluiEOJobApaga() throws Exception {
        ligar(admin);
        String estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        liberadas.clear();
        GOOGLE.chamadas.clear();

        recusa(concluir(admin, estado, 503), "GOOGLE_AGENDA_OUTRAS_INDISPONIVEL");
        assertThat(GOOGLE.chamadas).isEmpty();
        job.rodar();
        naoGuardaNada(admin);
        assertThat(api.get("/agenda/google", admin, 200).path("situacao").asString()).isEqualTo("CONECTADA");
    }

    @Test
    void recusaNoGoogleEncerraOPedidoEAcessoRetiradoApaga() throws Exception {
        conectar(admin);
        String estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        api.post("/agenda/google/recusa", admin, Map.of("motivo", "access_denied"), 200);
        recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_PEDIDO_VENCIDO");

        estado = estadoDe(autorizacao(admin, "/agenda/google/outras/autorizacao"));
        GOOGLE.escopo = CONCEDIDOS;
        concluir(admin, estado, 200);
        escolher(admin, idDe(admin, "Agenda principal"), idDe(admin, "Trabalho fictício"));
        evento(TRABALHO, "t1", "Reunião fictícia", Map.of("date", "2030-03-13"), Map.of("date", "2030-03-14"));
        GOOGLE.eventosForaDe = PRINCIPAL;
        assertThat(api.get(PERIODO, admin, 200).path("incompleto").asBoolean()).isTrue();

        GOOGLE.eventosForaDe = null;
        GOOGLE.acessoRetirado = true;
        recusa(api.get(PERIODO, admin, 422), "GOOGLE_AGENDA_OUTRAS_REVOGADO");
        naoGuardaNada(admin);
    }
}
