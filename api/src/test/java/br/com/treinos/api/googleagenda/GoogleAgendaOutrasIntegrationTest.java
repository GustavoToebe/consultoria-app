package br.com.treinos.api.googleagenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.web.Fuso;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * "Mostrar minhas outras agendas", só leitura, contra o Google de mentira: quem pode ligar (lista de consultorias), o pedido dos
 * dois escopos e o que foi concedido, só agendas da própria pessoa, só as escolhidas, só quem conectou vê, nada gravado nem em
 * log, e desligar apaga na hora (desconectar apaga as escolhas na hora e o token depois de revogado). Só dados fictícios.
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
    @Autowired private CacheDasOutrasAgendas memoria;
    @Autowired private GoogleAgendaRepositorio repositorio;
    @Autowired private LimiteTentativas limites;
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

    /** Cada compromisso de prova num dia, para não dar horário ocupado. */
    private int diaDaProva = 10;

    /** A conexão do Overtraining está como antes e um compromisso novo ainda chega à agenda dela no Google. */
    private void idaEVoltaIntacta(JsonNode login, Map<String, Object> antes) throws Exception {
        Map<String, Object> agora = conexao(login);
        assertThat(agora.get("token_cifrado")).isEqualTo(antes.get("token_cifrado"));
        assertThat(agora.get("agenda_id")).isEqualTo(antes.get("agenda_id"));
        assertThat(api.get("/agenda/google", login, 200).path("situacao").asString()).isEqualTo("CONECTADA");

        GOOGLE.escopo = GoogleCliente.ESCOPO;
        UUID aluno = api.criarAluno(login, "Aluno fictício " + UUID.randomUUID());
        String id = api.post("/agenda/compromissos", login, Map.of("alunoIds", List.of(aluno), "responsavelId",
                usuarioId(login), "data", LocalDate.now(Fuso.BRASILIA).plusDays(diaDaProva++).toString(), "hora", "09:00",
                "duracaoMinutos", 60, "tipo", "CONSULTA"), 200).path("id").asString();
        job.rodar();
        assertThat(GOOGLE.eventos).contains(agora.get("agenda_id") + "/" + id.replace("-", ""));
        assertThat(GOOGLE.chamadas("POST", "/revoke")).isEmpty();
    }

    private String estadoDasOutras(JsonNode login) throws Exception {
        return estadoDe(autorizacao(login, "/agenda/google/outras/autorizacao"));
    }

    // ---- testes ----

    @Test
    void recusarFecharOuDesmarcarMantemAConexaoEAOpcaoDesligada() throws Exception {
        conectar(admin);
        Map<String, Object> antes = conexao(admin);

        // Fechou a tela do Google: nada volta.
        estadoDasOutras(admin);
        naoGuardaNada(admin);
        idaEVoltaIntacta(admin, antes);

        // Recusou.
        estadoDasOutras(admin);
        api.post("/agenda/google/recusa", admin, Map.of("motivo", "access_denied"), 200);
        naoGuardaNada(admin);
        idaEVoltaIntacta(admin, antes);

        // Desmarcou um, o outro ou os dois: vale o "scope" que o Google devolve, não o que foi pedido.
        for (String concedido : new String[]{GoogleCliente.ESCOPO + " " + GoogleCliente.ESCOPO_LISTA,
                GoogleCliente.ESCOPO + " " + GoogleCliente.ESCOPO_EVENTOS_PROPRIOS, GoogleCliente.ESCOPO, ""}) {
            String estado = estadoDasOutras(admin);
            GOOGLE.escopo = concedido;
            recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_OUTRAS_SEM_PERMISSAO");
            naoGuardaNada(admin);
            idaEVoltaIntacta(admin, antes);
        }
        assertThat(api.get("/agenda/google", admin, 200).path("outrasAgendas").path("ligadas").asBoolean(true)).isFalse();
    }

    @Test
    void credencialQueFuncionaSoETrocadaDepoisQueANovaFunciona() throws Exception {
        ligar(admin);
        escolher(admin, idDe(admin, "Agenda principal"));
        Map<String, Object> antes = conexao(admin);

        // Religar sem conseguir ler com a nova: a anterior fica, com as escolhas.
        String estado = estadoDasOutras(admin);
        GOOGLE.escopo = CONCEDIDOS;
        GOOGLE.listaFora = true;
        recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_RECUSADO");
        assertThat(conexao(admin).get("outras_token_cifrado")).isEqualTo(antes.get("outras_token_cifrado"));
        assertThat(conexao(admin).get("outras_agendas")).isEqualTo(antes.get("outras_agendas"));
        GOOGLE.listaFora = false;
        idaEVoltaIntacta(admin, antes);

        // Religar dando certo: só a de leitura muda.
        estado = estadoDasOutras(admin);
        GOOGLE.escopo = CONCEDIDOS;
        concluir(admin, estado, 200);
        assertThat(conexao(admin).get("outras_token_cifrado")).isNotEqualTo(antes.get("outras_token_cifrado"));
        idaEVoltaIntacta(admin, antes);

        // Uma leitura começada com a anterior, recusada pelo Google depois de religar, não apaga a nova.
        UUID consultoria = consultoriaDe(admin);
        UUID linha = (UUID) antes.get("id");
        String nova = conexao(admin).get("outras_token_cifrado").toString();
        assertThat(repositorio.apagarOutrasRecusadas(consultoria, linha, antes.get("outras_token_cifrado").toString()))
                .isFalse();
        assertThat(conexao(admin).get("outras_token_cifrado")).isEqualTo(nova);
        assertThat(repositorio.apagarOutrasRecusadas(consultoria, linha, nova)).isTrue();
        naoGuardaNada(admin);
    }

    @Test
    void outraContaNaSegundaTelaNaoSeMistura() throws Exception {
        ligar(admin);
        Map<String, Object> antes = conexao(admin);

        // A outra conta não enxerga a "Overtraining": o Google responde 404 ou, sem o escopo dela, 403.
        for (int status : new int[]{404, 403}) {
            String estado = estadoDasOutras(admin);
            GOOGLE.escopo = GoogleCliente.ESCOPO_LISTA + " " + GoogleCliente.ESCOPO_EVENTOS_PROPRIOS;
            GOOGLE.statusDaAgenda = status;
            recusa(concluir(admin, estado, 422), "GOOGLE_AGENDA_OUTRAS_OUTRA_CONTA");
            GOOGLE.statusDaAgenda = 200;
            assertThat(conexao(admin).get("outras_token_cifrado")).isEqualTo(antes.get("outras_token_cifrado"));
            idaEVoltaIntacta(admin, antes);
        }
    }

    @Test
    void desligarApagaAMemoriaInclusiveDeLeituraEmAndamento() throws Exception {
        ligar(admin);
        String principal = idDe(admin, "Agenda principal");
        escolher(admin, principal);
        Map<String, Object> antes = conexao(admin);
        UUID conexao = (UUID) antes.get("id");
        evento(PRINCIPAL, "e1", TITULO, Map.of("date", "2030-03-10"), Map.of("date", "2030-03-11"));

        api.get(PERIODO, admin, 200);
        assertThat(memoria.temAlgo(conexao)).isTrue();
        api.delete("/agenda/google/outras", admin, 204);
        assertThat(memoria.temAlgo(conexao)).isFalse();
        naoGuardaNada(admin);
        idaEVoltaIntacta(admin, antes);

        String estado = estadoDasOutras(admin);
        GOOGLE.escopo = CONCEDIDOS;
        concluir(admin, estado, 200);
        escolher(admin, principal);
        GOOGLE.duranteALeitura = () -> {
            try {
                api.delete("/agenda/google/outras", admin, 204);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        };
        JsonNode resposta = api.get(PERIODO, admin, 409);
        recusa(resposta, "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
        assertThat(resposta.toString()).doesNotContain(TITULO);
        assertThat(memoria.temAlgo(conexao)).isFalse();
        naoGuardaNada(admin);
    }

    @Test
    void tituloLocalEConvidadosNuncaSaemEmLogAuditoriaAvisoOuErro(CapturedOutput saida) throws Exception {
        ligar(admin);
        escolher(admin, idDe(admin, "Agenda principal"));
        String local = "Consultório fictício da rua inventada";
        String convidado = "convidado.ficticio@exemplo.test";

        // Resposta cortada no meio e data ilegível: o erro não repete o que veio.
        String cortada = "{\"items\":[{\"summary\":\"" + TITULO + "\",\"location\":\"" + local + "\"";
        String dataRuim = "{\"items\":[{\"summary\":\"" + TITULO + "\",\"location\":\"" + local + "\",\"start\":{\"date\":\""
                + TITULO + "\"},\"end\":{\"date\":\"2030-03-11\"}}]}";
        for (String corpo : new String[]{cortada, dataRuim}) {
            GOOGLE.corpoDosEventos = corpo;
            JsonNode resposta = api.get(PERIODO, admin, 200);
            assertThat(resposta.path("incompleto").asBoolean()).isTrue();
            assertThat(resposta.toString()).doesNotContain(TITULO, local);
        }

        // Mesmo que o Google mande local e convidados (não são pedidos), eles não passam.
        ObjectNode e = json.createObjectNode().put("id", "e9").put("summary", TITULO).put("location", local);
        e.set("start", json.valueToTree(Map.of("date", "2030-03-10")));
        e.set("end", json.valueToTree(Map.of("date", "2030-03-11")));
        e.set("attendees", json.valueToTree(List.of(Map.of("email", convidado))));
        GOOGLE.noGoogle(PRINCIPAL, e, Instant.now());
        assertThat(api.get(PERIODO, admin, 200).toString()).contains(TITULO).doesNotContain(local, convidado);

        UUID consultoria = consultoriaDe(admin);
        for (String tabela : new String[]{"auditoria", "notificacao", "google_agenda_erro", "google_agenda_conexao"}) {
            assertThat(banco.queryForList("select * from " + tabela + " where consultoria_id = ?", consultoria).toString())
                    .doesNotContain(TITULO, local, convidado);
        }
        assertThat(saida.getAll()).contains("RESPOSTA_INVALIDA").doesNotContain(TITULO, local, convidado);
    }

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
        // As escolhas saem na hora e nada mais é lido; o token fica cifrado só até o job conseguir revogá-lo.
        Map<String, Object> encerrando = conexao(admin);
        assertThat(encerrando.get("outras_agendas")).isNull();
        assertThat(encerrando.get("outras_token_cifrado")).isNotNull();
        assertThat(memoria.temAlgo((UUID) encerrando.get("id"))).isFalse();
        recusa(api.get(PERIODO, admin, 409), "GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO");
        // Desligar a opção agora (outra aba) não tira o token que ainda vai ser revogado.
        api.delete("/agenda/google/outras", admin, 204);

        GOOGLE.fora = false;
        GOOGLE.chamadas.clear();
        banco.update("update google_agenda_conexao set proxima_tentativa = now() where usuario_id = ?::uuid", usuarioId(admin));
        job.rodar();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(2);
        assertThat(banco.queryForObject("select count(*) from google_agenda_conexao where usuario_id = ?::uuid",
                Integer.class, usuarioId(admin))).isZero();
    }

    @Test
    void desistirDeEncerrarEAgendaApagadaTambemRevogamODeLeitura() throws Exception {
        ligar(admin);
        GOOGLE.calendarioFora = true;
        api.delete("/agenda/google/conexao", admin, 204);
        banco.update("update google_agenda_conexao set tentativas = ?, proxima_tentativa = now() where usuario_id = ?::uuid",
                GoogleAgendaService.TENTATIVAS_DE_ENCERRAR - 1, usuarioId(admin));
        job.rodar();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(2);
        assertThat(banco.queryForObject("select count(*) from google_agenda_conexao where usuario_id = ?::uuid",
                Integer.class, usuarioId(admin))).isZero();

        GOOGLE.calendarioFora = false;
        ligar(admin);
        GOOGLE.chamadas.clear();
        GOOGLE.agendaSumiu = true;
        banco.update("update google_agenda_conexao set proxima_leitura = now() where usuario_id = ?::uuid", usuarioId(admin));
        job.rodar();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(2);
        naoGuardaNada(admin);
    }

    @Test
    void acessoRetiradoAoDesconectarAindaRevogaODeLeitura() throws Exception {
        ligar(admin);
        GOOGLE.chamadas.clear();
        GOOGLE.acessoRetirado = true;
        api.delete("/agenda/google/conexao", admin, 204);
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(banco.queryForObject("select count(*) from google_agenda_conexao where usuario_id = ?::uuid",
                Integer.class, usuarioId(admin))).isZero();
    }

    @Test
    void desligarDuranteATrocaDoCodigoVenceOLigar() throws Exception {
        conectar(admin);
        Map<String, Object> antes = conexao(admin);
        String estado = estadoDasOutras(admin);
        GOOGLE.escopo = CONCEDIDOS;
        GOOGLE.duranteATroca = () -> {
            try {
                api.delete("/agenda/google/outras", admin, 204);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        };

        recusa(concluir(admin, estado, 409), "GOOGLE_AGENDA_OUTRAS_DESLIGADAS");
        naoGuardaNada(admin);
        assertThat(conexao(admin).get("estado_outras")).isEqualTo(false);
        idaEVoltaIntacta(admin, antes);
    }

    @Test
    void limiteDePedidosValeAntesDeChamarOGoogle() throws Exception {
        ligar(admin);
        // O pedido de autorização do ligar já gastou 1 dos 600.
        for (int i = 0; i < 599; i++) {
            limites.outrasAgendasDoGoogle(UUID.fromString(usuarioId(admin)));
        }
        GOOGLE.chamadas.clear();

        todasAsRotas(admin, 429, "LOGIN_LIMITADO");
        assertThat(GOOGLE.chamadas).isEmpty();
        // Desligar não gasta nem depende do limite.
        api.delete("/agenda/google/outras", admin, 204);
    }

    @Test
    void linkSoDoGoogleAgenda() throws Exception {
        ligar(admin);
        escolher(admin, idDe(admin, "Agenda principal"));
        String[] links = {"https://www.google.com/calendar/event?eid=a", "https://calendar.google.com/calendar/event?eid=b",
                "https://www.google.com/url?q=https://exemplo.test", "https://www.google.com.exemplo.test/calendar/c",
                "http://www.google.com/calendar/d", "javascript:alert(1)"};
        for (int i = 0; i < links.length; i++) {
            ObjectNode e = json.createObjectNode().put("id", "l" + i).put("summary", "Item " + i).put("htmlLink", links[i]);
            e.set("start", json.valueToTree(Map.of("date", "2030-03-10")));
            e.set("end", json.valueToTree(Map.of("date", "2030-03-11")));
            GOOGLE.noGoogle(PRINCIPAL, e, Instant.now());
        }

        List<String> voltaram = new ArrayList<>();
        api.get(PERIODO, admin, 200).path("eventos")
                .forEach(e -> voltaram.add(e.path("link").asString(null)));
        assertThat(voltaram).containsExactly(links[0], links[1], null, null, null, null);
    }

    @Test
    void desconectarRevogaOsDoisTokens() throws Exception {
        ligar(admin);
        // Os dois antes de a linha sair: depois dela já daria para conectar de novo.
        List<Integer> linhasAoRevogar = new CopyOnWriteArrayList<>();
        GOOGLE.duranteARevogacao = () -> linhasAoRevogar.add(banco.queryForObject(
                "select count(*) from google_agenda_conexao where usuario_id = ?::uuid", Integer.class, usuarioId(admin)));
        api.delete("/agenda/google/conexao", admin, 204);

        assertThat(linhasAoRevogar).containsExactly(1, 1);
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
