package br.com.treinos.api.googleagenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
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
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A volta do Google Agenda (V607), contra o Google de mentira: o que nasce, muda e some lá; a mudança dos dois lados; o que o
 * app não representa; compromisso mudado lá (só pendência); sync vencido, resposta pela metade, agenda apagada; isolamento
 * entre membros e consultorias; nada de título em log ou auditoria. Só dados fictícios; o job é chamado à mão.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class GoogleAgendaVoltaIntegrationTest extends AbstractIntegrationTest {

    private static final GoogleDeMentira GOOGLE = new GoogleDeMentira();
    private static final LocalDate DIA = LocalDate.now(Fuso.BRASILIA).plusDays(10);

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

    private ApiDeTeste api;
    private JsonNode admin;
    private String agenda;
    private final List<UUID> consultorias = new ArrayList<>();

    @BeforeEach
    void preparar() throws Exception {
        GOOGLE.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = novoTreinador();
        agenda = conectar(admin);
    }

    @AfterEach
    void limpar() {
        consultorias.forEach(c -> {
            banco.update("delete from google_agenda_conexao where consultoria_id = ?", c);
            banco.update("delete from reserva_link where consultoria_id = ?", c);
        });
    }

    // ---- auxiliares ----

    private JsonNode novoTreinador() throws Exception {
        JsonNode login = api.novoTreinador();
        consultorias.add(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                usuarioId(login)));
        return login;
    }

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private JsonNode outroMembro() throws Exception {
        String perfilId = api.get("/eu", admin, 200).path("perfil").path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilId), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private String conectar(JsonNode login) throws Exception {
        String url = api.post("/agenda/google/autorizacao", login, Map.of(), 200).path("url").asString();
        api.post("/agenda/google/conexao", login, Map.of("codigo", "codigo-ficticio", "estado",
                url.substring(url.indexOf("&state=") + "&state=".length())), 200);
        return banco.queryForObject("select agenda_id from google_agenda_conexao where usuario_id = ?::uuid", String.class,
                usuarioId(login));
    }

    /** A próxima leitura é agora, sem esperar o intervalo. */
    private void ler() {
        consultorias.forEach(c -> {
            banco.update("update google_agenda_conexao set proxima_leitura = now() where consultoria_id = ?", c);
            banco.update("update google_agenda_fila set proxima_tentativa = now() where consultoria_id = ?", c);
        });
        job.rodar();
    }

    private ObjectNode la(String id, String titulo, LocalDate dia, String hora, int minutos) {
        ObjectNode e = json.createObjectNode().put("id", id).put("summary", titulo).put("location", "Praça fictícia");
        String inicio = dia + "T" + hora + ":00-03:00";
        e.putObject("start").put("dateTime", inicio).put("timeZone", "America/Sao_Paulo");
        e.putObject("end").put("dateTime", java.time.OffsetDateTime.parse(inicio).plusMinutes(minutos).toString())
                .put("timeZone", "America/Sao_Paulo");
        return e;
    }

    private static Instant depois() {
        return Instant.now().plusSeconds(120);
    }

    private static Instant antes() {
        return Instant.now().minusSeconds(3600);
    }

    private List<UUID> eventosDe(JsonNode login) {
        return banco.queryForList("select id from evento_agenda where dono_id = ?::uuid order by data_inicio, id",
                UUID.class, usuarioId(login));
    }

    private JsonNode evento(JsonNode login, UUID id) throws Exception {
        return api.get("/agenda/eventos/" + id, login, 200);
    }

    private JsonNode unico(JsonNode login) throws Exception {
        assertThat(eventosDe(login)).hasSize(1);
        return evento(login, eventosDe(login).getFirst());
    }

    private Map<String, Object> pedido(String hora, String titulo) throws Exception {
        JsonNode agendas = api.get("/agenda/agendas", admin, 200);
        String pessoal = agendas.isEmpty()
                ? api.post("/agenda/agendas", admin, Map.of("nome", "Pessoal", "cor", "AZUL"), 200).path("id").asString()
                : agendas.get(0).path("id").asString();
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("agendaId", pessoal);
        corpo.put("titulo", titulo);
        corpo.put("descricao", "Descrição fictícia");
        corpo.put("local", "Sala 3");
        corpo.put("data", DIA.toString());
        corpo.put("diaInteiro", false);
        corpo.put("hora", hora);
        corpo.put("duracaoMinutos", 60);
        return corpo;
    }

    private JsonNode editar(UUID id, Map<String, Object> corpo) throws Exception {
        corpo.put("versao", evento(admin, id).path("versao").asLong());
        return api.put("/agenda/eventos/" + id, admin, corpo, 200);
    }

    private static String hex(Object id) {
        return id.toString().replace("-", "");
    }

    private JsonNode compromisso() throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("alunoIds", List.of(api.criarAluno(admin, "Aluno Fictício")));
        corpo.put("responsavelId", usuarioId(admin));
        corpo.put("data", DIA.toString());
        corpo.put("hora", "09:00");
        corpo.put("duracaoMinutos", 60);
        corpo.put("local", "Sala 2");
        corpo.put("tipo", "CONSULTA");
        return api.post("/agenda/compromissos", admin, corpo, 200);
    }

    private int auditorias(String acao) {
        return banco.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ?", Integer.class,
                consultorias.getFirst(), acao);
    }

    // ---- testes ----

    @Test
    void oQueNasceMudaESomeNoGoogleValeNaAgendaPessoal(CapturedOutput saida) throws Exception {
        GOOGLE.porPagina = 1;
        GOOGLE.noGoogle(agenda, la("nascido1", "Consulta médica inventada", DIA, "08:00", 30), Instant.now());
        ObjectNode inteiro = json.createObjectNode().put("id", "nascido2").put("summary", "Feriado inventado")
                .put("description", "segredo inventado");
        inteiro.putObject("start").put("date", DIA.plusDays(1).toString());
        inteiro.putObject("end").put("date", DIA.plusDays(2).toString());
        GOOGLE.noGoogle(agenda, inteiro, Instant.now());
        ler();

        List<UUID> ids = eventosDe(admin);
        assertThat(ids).hasSize(2);
        JsonNode primeiro = evento(admin, ids.get(0));
        assertThat(primeiro.path("titulo").asString()).isEqualTo("Consulta médica inventada");
        assertThat(primeiro.path("local").asString()).isEqualTo("Praça fictícia");
        assertThat(primeiro.path("hora").asString()).startsWith("08:00");
        assertThat(primeiro.path("duracaoMinutos").asInt()).isEqualTo(30);
        JsonNode segundo = evento(admin, ids.get(1));
        assertThat(segundo.path("diaInteiro").asBoolean()).isTrue();
        assertThat(segundo.path("descricao").asString("")).isEmpty();

        // Ler de novo não duplica nem devolve ao Google o que veio de lá.
        GOOGLE.chamadas.clear();
        ler();
        assertThat(eventosDe(admin)).isEqualTo(ids);
        assertThat(GOOGLE.chamadas).noneMatch(c -> List.of("POST", "PUT", "PATCH", "DELETE").contains(c.metodo())
                && c.caminho().startsWith("/calendar/"));

        // Editar aqui retoca o mesmo evento de lá, sem criar outro nem apagar o que o app não guarda.
        Map<String, Object> corpo = pedido("15:00", "Feriado inventado");
        corpo.put("data", DIA.plusDays(1).toString());
        editar(ids.get(1), corpo);
        ler();
        assertThat(GOOGLE.eventos).containsExactlyInAnyOrder(agenda + "/nascido1", agenda + "/nascido2");
        assertThat(GOOGLE.guardado(agenda, "nascido2").path("description").asString()).isEqualTo("segredo inventado");
        assertThat(GOOGLE.guardado(agenda, "nascido2").path("start").path("dateTime").asString()).contains("T15:00");
        assertThat(GOOGLE.guardado(agenda, "nascido2").path("start").has("date")).isFalse();

        GOOGLE.noGoogle(agenda, la("nascido1", "Novo nome inventado", DIA.plusDays(3), "10:00", 45), depois());
        GOOGLE.apagarNoGoogle(agenda, "nascido2", depois());
        ler();
        JsonNode mudado = unico(admin);
        assertThat(mudado.path("titulo").asString()).isEqualTo("Novo nome inventado");
        assertThat(mudado.path("data").asString()).isEqualTo(DIA.plusDays(3).toString());

        assertThat(auditorias("GOOGLE_AGENDA_TRAZIDA")).isPositive();
        assertThat(banco.queryForList("select resumo from auditoria where consultoria_id = ?", String.class,
                consultorias.getFirst())).noneMatch(r -> r.contains("inventad") || r.contains("fictíci"));
        assertThat(saida.getAll()).doesNotContain("Consulta médica inventada", "Novo nome inventado", "Praça fictícia");
    }

    @Test
    void oEventoDoAppVaiComTituloEMudadoOuApagadoLaMudaAqui() throws Exception {
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());
        ler();
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("summary").asString()).isEqualTo("Dentista fictício");

        GOOGLE.noGoogle(agenda, la(hex(id), "Dentista fictício", DIA, "11:00", 60), depois());
        ler();
        assertThat(unico(admin).path("hora").asString()).startsWith("11:00");
        assertThat(unico(admin).path("descricao").asString()).isEqualTo("Descrição fictícia");

        GOOGLE.apagarNoGoogle(agenda, hex(id), depois());
        ler();
        assertThat(eventosDe(admin)).isEmpty();
        assertThat(GOOGLE.eventos).isEmpty();
    }

    @Test
    void comOsDoisLadosMudadosValeOMaisRecente() throws Exception {
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());
        ler();

        GOOGLE.noGoogle(agenda, la(hex(id), "Dentista fictício", DIA, "11:00", 60), antes());
        editar(id, pedido("14:00", "Dentista fictício"));
        ler();
        assertThat(unico(admin).path("hora").asString()).startsWith("14:00");
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("start").path("dateTime").asString()).contains("T14:00");

        editar(id, pedido("15:00", "Dentista fictício"));
        GOOGLE.noGoogle(agenda, la(hex(id), "Dentista fictício", DIA, "17:00", 60), depois());
        ler();
        assertThat(unico(admin).path("hora").asString()).startsWith("17:00");
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("start").path("dateTime").asString()).contains("T17:00");
    }

    @Test
    void semOTituloNoGoogleMudarOHorarioLaNaoTrocaOTituloDaqui() throws Exception {
        api.put("/agenda/google/preferencias", admin, Map.of("mostrarTitulo", false), 200);
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());
        ler();
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("summary").asString()).isEqualTo("Compromisso");

        GOOGLE.noGoogle(agenda, la(hex(id), "Compromisso", DIA, "11:00", 60), depois());
        ler();
        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Dentista fictício");
        assertThat(unico(admin).path("hora").asString()).startsWith("11:00");
    }

    @Test
    void serieDoGoogleEOcorrenciaMudadaLaEntramComoSerieEAlteracao() throws Exception {
        ObjectNode serie = la("serie1", "Treino inventado", DIA, "07:00", 60);
        serie.putArray("recurrence").add("RRULE:FREQ=DAILY;COUNT=4");
        GOOGLE.noGoogle(agenda, serie, Instant.now());
        ler();
        UUID id = eventosDe(admin).getFirst();
        assertThat(unico(admin).path("repeticao").path("tipo").asString()).isEqualTo("DIARIA");

        String carimbo = DIA.plusDays(1).format(DateTimeFormatter.BASIC_ISO_DATE) + "T100000Z";
        ObjectNode mudada = la("serie1_" + carimbo, "Treino inventado", DIA.plusDays(1), "18:00", 60)
                .put("recurringEventId", "serie1");
        mudada.putObject("originalStartTime").put("dateTime", DIA.plusDays(1) + "T07:00:00-03:00");
        GOOGLE.noGoogle(agenda, mudada, depois());
        ObjectNode cancelada = json.createObjectNode().put("id", "serie1_x").put("status", "cancelled")
                .put("recurringEventId", "serie1");
        cancelada.putObject("originalStartTime").put("dateTime", DIA.plusDays(2) + "T07:00:00-03:00");
        GOOGLE.noGoogle(agenda, cancelada, depois());
        ler();

        assertThat(eventosDe(admin)).containsExactly(id);
        assertThat(banco.queryForList("select cancelada from evento_agenda_excecao where evento_id = ? "
                + "order by data_original", Boolean.class, id)).containsExactly(false, true);
        assertThat(api.get("/agenda/eventos/" + id + "?ocorrencia=" + DIA.plusDays(1), admin, 200).path("ocorrencia")
                .path("hora").asString()).startsWith("18:00");
    }

    @Test
    void repeticaoQueOAppNaoTemEMostradaSemEditar() throws Exception {
        ObjectNode quinzenal = la("quinzenal1", "Reunião inventada", DIA, "12:00", 60);
        quinzenal.putArray("recurrence").add("RRULE:FREQ=WEEKLY;INTERVAL=2");
        GOOGLE.instancias.put(agenda + "/quinzenal1", List.of(la("quinzenal1_a", "Reunião inventada", DIA, "12:00", 60),
                la("quinzenal1_b", "Reunião inventada", DIA.plusWeeks(2), "12:00", 60)));
        GOOGLE.noGoogle(agenda, quinzenal, Instant.now());
        ler();

        List<UUID> ids = eventosDe(admin);
        assertThat(ids).hasSize(2);
        Map<String, Object> corpo = pedido("13:00", "Outro");
        corpo.put("versao", evento(admin, ids.getFirst()).path("versao").asLong());
        assertThat(api.put("/agenda/eventos/" + ids.getFirst(), admin, corpo, 409).path("codigo").asString())
                .isEqualTo("EVENTO_SO_NO_GOOGLE");
        assertThat(api.get("/agenda/google/itens", admin, 200).path("somenteNoGoogle")).hasSize(2);

        GOOGLE.chamadas.clear();
        ler();
        assertThat(eventosDe(admin)).isEqualTo(ids);
        assertThat(GOOGLE.chamadas).noneMatch(c -> List.of("PUT", "PATCH", "DELETE").contains(c.metodo()));

        GOOGLE.apagarNoGoogle(agenda, "quinzenal1", depois());
        ler();
        assertThat(eventosDe(admin)).isEmpty();
    }

    @Test
    void compromissoMudadoNoGoogleSoViraPendenciaAteAPessoaDecidir() throws Exception {
        String id = compromisso().path("id").asString();
        ler();
        ObjectNode movido = GOOGLE.guardado(agenda, hex(id)).deepCopy();
        movido.putObject("start").put("dateTime", DIA + "T10:30:00-03:00");
        movido.putObject("end").put("dateTime", DIA + "T11:30:00-03:00");
        long avisos = banco.queryForObject("select count(*) from aviso_compromisso", Long.class);
        GOOGLE.noGoogle(agenda, movido, depois());
        ler();

        JsonNode mudancas = api.get("/agenda/google/mudancas", admin, 200);
        assertThat(mudancas).hasSize(1);
        assertThat(mudancas.get(0).path("antes").path("hora").asString()).startsWith("09:00");
        assertThat(mudancas.get(0).path("depois").path("hora").asString()).startsWith("10:30");
        assertThat(mudancas.toString()).doesNotContain("Aluno");
        assertThat(api.get("/agenda/google", admin, 200).path("mudancas").asInt()).isEqualTo(1);
        assertThat(api.get("/agenda/compromissos/" + id, admin, 200).toString()).contains("09:00");
        assertThat(banco.queryForObject("select count(*) from aviso_compromisso", Long.class)).isEqualTo(avisos);

        api.post("/agenda/google/mudancas/" + id + "/manter", admin, Map.of(), 204);
        ler();
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("start").path("dateTime").asString()).contains("T09:00");
        assertThat(api.get("/agenda/google/mudancas", admin, 200)).isEmpty();

        GOOGLE.apagarNoGoogle(agenda, hex(id), depois());
        ler();
        assertThat(api.get("/agenda/google/mudancas", admin, 200).get(0).path("apagado").asBoolean()).isTrue();
        assertThat(api.get("/agenda/compromissos/" + id, admin, 200).path("cancelado").asBoolean()).isFalse();
    }

    @Test
    void syncVencidoEMeiaRespostaNaoDuplicamNemApagam() throws Exception {
        GOOGLE.noGoogle(agenda, la("nascido1", "Um inventado", DIA, "08:00", 30), Instant.now());
        api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200);
        ler();
        List<UUID> ids = eventosDe(admin);
        assertThat(ids).hasSize(2);

        GOOGLE.syncVencido = true;
        ler();
        assertThat(eventosDe(admin)).isEqualTo(ids);
        assertThat(GOOGLE.eventos).hasSize(2);

        GOOGLE.apagarNoGoogle(agenda, "nascido1", depois());
        GOOGLE.pelaMetade = true;
        ler();
        assertThat(eventosDe(admin)).isEqualTo(ids);
        JsonNode falha = api.get("/agenda/google", admin, 200).path("falha");
        assertThat(falha.path("codigo").asString()).startsWith("GA-");
        assertThat(falha.path("oQueFazer").asString()).isNotBlank();

        GOOGLE.pelaMetade = false;
        ler();
        assertThat(eventosDe(admin)).hasSize(1);
        assertThat(api.get("/agenda/google", admin, 200).path("falha").isNull()).isTrue();
    }

    @Test
    void agendaApagadaOuContaDesligadaDeixamTudoNoApp() throws Exception {
        GOOGLE.noGoogle(agenda, la("nascido1", "Um inventado", DIA, "08:00", 30), Instant.now());
        ler();
        GOOGLE.agendaSumiu = true;
        ler();
        assertThat(api.get("/agenda/google", admin, 200).path("situacao").asString()).isEqualTo("AGENDA_APAGADA");
        assertThat(eventosDe(admin)).hasSize(1);

        GOOGLE.agendaSumiu = false;
        String nova = conectar(admin);
        ler();
        assertThat(GOOGLE.eventos).contains(nova + "/" + hex(eventosDe(admin).getFirst()));

        api.delete("/agenda/google/conexao", admin, 204);
        assertThat(eventosDe(admin)).hasSize(1);
    }

    @Test
    void cadaUmSoTrazDaPropriaAgendaMesmoComIdDeOutro() throws Exception {
        JsonNode membro = outroMembro();
        JsonNode outra = novoTreinador();
        String doMembro = conectar(membro);
        String daOutra = conectar(outra);
        UUID meu = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());

        GOOGLE.noGoogle(doMembro, la(hex(meu), "Invasão inventada", DIA, "20:00", 60), depois());
        GOOGLE.noGoogle(daOutra, la(hex(meu), "Invasão inventada", DIA, "20:00", 60), depois());
        GOOGLE.noGoogle(daOutra, la("daoutra", "Só da outra", DIA, "21:00", 60), depois());
        ler();

        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Dentista fictício");
        assertThat(unico(admin).path("hora").asString()).startsWith("09:00");
        assertThat(eventosDe(membro)).isEmpty();
        // O id no formato do app só vale para item do próprio membro; o resto da agenda dela entra.
        assertThat(unico(outra).path("titulo").asString()).isEqualTo("Só da outra");
        assertThat(GOOGLE.eventos).contains(doMembro + "/" + hex(meu), daOutra + "/" + hex(meu));
        assertThat(api.get("/agenda/google/mudancas", membro, 200)).isEmpty();
    }

    @Test
    void sincronizarAgoraTemLimiteEARecusaDoGoogleGeraCodigo() throws Exception {
        api.post("/agenda/google/sincronizar", admin, Map.of(), 200);
        GOOGLE.chamadas.clear();
        api.post("/agenda/google/sincronizar", admin, Map.of(), 200);
        assertThat(GOOGLE.chamadas).isEmpty();

        JsonNode recusa = api.post("/agenda/google/recusa", admin, Map.of("motivo", "admin_policy_enforced"), 200);
        assertThat(recusa.path("codigo").asString()).startsWith("GA-");
        assertThat(recusa.path("mensagem").asString()).contains("empresa ou escola");
        api.post("/agenda/google/recusa", admin, Map.of("motivo", "Texto Livre"), 400);
    }

    private ObjectNode quinzenal(String id, String titulo) {
        ObjectNode e = la(id, titulo, DIA, "09:00", 60);
        e.putArray("recurrence").add("RRULE:FREQ=WEEKLY;INTERVAL=2");
        return e;
    }

    private String codigoDaFalha() {
        return banco.queryForObject("select falha from google_agenda_conexao where consultoria_id = ?", String.class,
                consultorias.getFirst());
    }

    @Test
    void oQueNasceuNoAppNuncaViraCopiaENaoPerdeOTituloAoVoltarAoSimples() throws Exception {
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());
        ler();
        GOOGLE.noGoogle(agenda, quinzenal(hex(id), "Dentista fictício"), depois());
        ler();
        ler();

        assertThat(eventosDe(admin)).containsExactly(id);
        assertThat(unico(admin).path("descricao").asString()).isEqualTo("Descrição fictícia");
        assertThat(codigoDaFalha()).isEqualTo("ITEM_IGNORADO");
        assertThat(GOOGLE.guardado(agenda, hex(id)).has("recurrence")).isTrue();

        ObjectNode simples = la(hex(id), "Dentista fictício", DIA, "11:00", 60);
        GOOGLE.noGoogle(agenda, simples, depois());
        ler();
        assertThat(eventosDe(admin)).containsExactly(id);
        assertThat(unico(admin).path("hora").asString()).startsWith("11:00");
        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Dentista fictício");
    }

    @Test
    void doGoogleViraCopiaSoQuandoAsDatasChegamEARenovacaoSemRespostaNaoApaga() throws Exception {
        GOOGLE.noGoogle(agenda, la("nascido1", "Reunião inventada", DIA, "09:00", 60), Instant.now());
        ler();
        UUID id = eventosDe(admin).getFirst();

        GOOGLE.statusDasInstancias = 500;
        GOOGLE.noGoogle(agenda, quinzenal("nascido1", "Reunião inventada"), depois());
        ler();
        assertThat(eventosDe(admin)).containsExactly(id);

        GOOGLE.statusDasInstancias = 200;
        GOOGLE.instancias.put(agenda + "/nascido1", List.of(la("nascido1_a", "Reunião inventada", DIA, "09:00", 60),
                la("nascido1_b", "Reunião inventada", DIA.plusWeeks(2), "09:00", 60)));
        ler();
        List<UUID> copias = eventosDe(admin);
        assertThat(copias).hasSize(2).doesNotContain(id);

        GOOGLE.statusDasInstancias = 404;
        banco.update("update google_agenda_vinculo set expandido_em = current_date - 60 where consultoria_id = ?",
                consultorias.getFirst());
        ler();
        assertThat(eventosDe(admin)).isEqualTo(copias);

        // Acesso retirado e desligado: não há mais onde editar lá, então passa a ser editável aqui.
        GOOGLE.acessoRetirado = true;
        ler();
        api.delete("/agenda/google/conexao", admin, 204);
        editar(copias.getFirst(), pedido("10:00", "Agora daqui"));
    }

    @Test
    void umaSerieComErroNaoTravaORestoDaLeitura() throws Exception {
        GOOGLE.statusDasInstancias = 400;
        GOOGLE.noGoogle(agenda, quinzenal("quinzenal1", "Reunião inventada"), Instant.now());
        GOOGLE.noGoogle(agenda, la("nascido1", "Um inventado", DIA, "08:00", 30), Instant.now());
        ler();

        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Um inventado");
        assertThat(codigoDaFalha()).isEqualTo("ITEM_IGNORADO");
        assertThat(api.get("/agenda/google", admin, 200).path("sincronizadoEm").isNull()).isFalse();

        // Abrir a Agenda sem novidade no Google não apaga o aviso; com novidade que entra, sim.
        banco.update("update google_agenda_conexao set proxima_leitura = now() where consultoria_id = ?",
                consultorias.getFirst());
        api.post("/agenda/google/sincronizar", admin, Map.of(), 200);
        assertThat(codigoDaFalha()).isEqualTo("ITEM_IGNORADO");
        GOOGLE.noGoogle(agenda, la("nascido2", "Outro inventado", DIA.plusDays(1), "08:00", 30), Instant.now());
        ler();
        assertThat(codigoDaFalha()).isNull();
    }

    @Test
    void respostaPelaMetadeNasDatasNaoPerdeAMudanca() throws Exception {
        GOOGLE.noGoogle(agenda, la("nascido1", "Reunião inventada", DIA, "09:00", 60), Instant.now());
        ler();
        List<UUID> antes = eventosDe(admin);

        GOOGLE.instanciasPelaMetade = true;
        GOOGLE.instancias.put(agenda + "/nascido1", List.of(la("nascido1_a", "Reunião inventada", DIA, "09:00", 60),
                la("nascido1_b", "Reunião inventada", DIA.plusWeeks(2), "09:00", 60)));
        GOOGLE.noGoogle(agenda, quinzenal("nascido1", "Reunião inventada"), depois());
        ler();
        assertThat(eventosDe(admin)).isEqualTo(antes);

        GOOGLE.instanciasPelaMetade = false;
        ler();
        assertThat(eventosDe(admin)).hasSize(2);
    }

    @Test
    void comReservaNoTituloOQueNasceuNoGoogleMantemOTituloDeLa() throws Exception {
        GOOGLE.noGoogle(agenda, la("nascido1", "Reserva: mesa inventada", DIA, "08:00", 30), Instant.now());
        ler();
        editar(eventosDe(admin).getFirst(), pedido("16:00", "Reserva: mesa inventada"));
        ler();

        assertThat(GOOGLE.guardado(agenda, "nascido1").path("summary").asString()).isEqualTo("Reserva: mesa inventada");
        assertThat(GOOGLE.guardado(agenda, "nascido1").path("start").path("dateTime").asString()).contains("T16:00");
    }

    @Test
    void serieDoAppComRepeticaoSoDoGoogleNaoEReescritaPorMudancaDeLa() throws Exception {
        Map<String, Object> semanal = pedido("09:00", "Treino inventado");
        semanal.put("repeticao", Map.of("tipo", "SEMANAL", "diasDaSemana", List.of(DIA.getDayOfWeek().name())));
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, semanal, 200).path("id").asString());
        ler();
        GOOGLE.noGoogle(agenda, quinzenal(hex(id), "Treino inventado"), depois());
        ler();

        GOOGLE.noGoogle(agenda, quinzenal(hex(id), "Outro nome inventado"), depois());
        ObjectNode cancelada = json.createObjectNode().put("id", hex(id) + "_x").put("status", "cancelled")
                .put("recurringEventId", hex(id));
        cancelada.putObject("originalStartTime").put("dateTime", DIA.plusWeeks(2) + "T09:00:00-03:00");
        GOOGLE.noGoogle(agenda, cancelada, depois());
        ler();
        ler();

        assertThat(evento(admin, id).path("titulo").asString()).isEqualTo("Outro nome inventado");
        assertThat(evento(admin, id).path("repeticao").path("tipo").asString()).isEqualTo("SEMANAL");
        assertThat(banco.queryForObject("select count(*) from evento_agenda_excecao where evento_id = ?", Integer.class, id))
                .isZero();
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("recurrence").get(0).asString()).contains("INTERVAL=2");
    }

    @Test
    void comARespostaDoEnvioPerdidaOTituloDaquiFica() throws Exception {
        UUID id = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Dentista fictício"), 200).path("id")
                .asString());
        ler();
        api.put("/agenda/google/preferencias", admin, Map.of("mostrarTitulo", false), 200);
        GOOGLE.respostaPerdida = true;
        ler();
        assertThat(GOOGLE.guardado(agenda, hex(id)).path("summary").asString()).isEqualTo("Compromisso");

        ler();
        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Dentista fictício");
    }

    @Test
    void reservaVaiSemONomeENadaNoGoogleACancelaOuMuda() throws Exception {
        UUID reservado = UUID.fromString(api.post("/agenda/eventos", admin, pedido("09:00", "Fulana Inventada, avaliação"),
                200).path("id").asString());
        api.post("/agenda/eventos", admin, pedido("14:00", "Reserva: Beltrano Inventado"), 200);
        UUID link = UUID.randomUUID();
        banco.update("insert into reserva_link (id, consultoria_id, membro_id, codigo, nome, duracao_minutos, "
                + "intervalo_minutos, antecedencia_horas, dias_a_frente) values (?, ?, ?::uuid, ?, 'Avaliação', 60, 0, 0, 30)",
                link, consultorias.getFirst(), usuarioId(admin), link.toString());
        banco.update("insert into reserva (id, consultoria_id, link_id, membro_id, situacao, inicio, fim, nome, whatsapp, "
                + "email, evento_id, origem_hash, ciencia_texto) values (?, ?, ?, ?::uuid, 'CONFIRMADA', now(), now(), "
                + "'Fulana Inventada', '11987654321', 'fulana@exemplo.invalid', ?, 'x', 'x')", UUID.randomUUID(),
                consultorias.getFirst(), link, usuarioId(admin), reservado);
        ler();
        assertThat(GOOGLE.guardado(agenda, hex(reservado)).path("summary").asString()).isEqualTo("Reserva");
        assertThat(GOOGLE.chamadas).noneMatch(c -> c.corpo().contains("Fulana") || c.corpo().contains("Beltrano"));

        GOOGLE.apagarNoGoogle(agenda, hex(reservado), depois());
        ler();
        ler();
        assertThat(evento(admin, reservado).path("hora").asString()).startsWith("09:00");
        assertThat(banco.queryForObject("select evento_id from reserva where consultoria_id = ?", UUID.class,
                consultorias.getFirst())).isEqualTo(reservado);
        assertThat(GOOGLE.eventos).contains(agenda + "/" + hex(reservado));

        GOOGLE.noGoogle(agenda, la(hex(reservado), "Outro nome", DIA, "18:00", 60), depois());
        ler();
        ler();
        assertThat(evento(admin, reservado).path("hora").asString()).startsWith("09:00");
        assertThat(evento(admin, reservado).path("titulo").asString()).isEqualTo("Fulana Inventada, avaliação");
        assertThat(GOOGLE.guardado(agenda, hex(reservado)).path("summary").asString()).isEqualTo("Reserva");
        assertThat(GOOGLE.guardado(agenda, hex(reservado)).path("start").path("dateTime").asString()).contains("T09:00");
    }

    @Test
    void comOTituloDesligadoOQueNasceuNoGoogleMantemOTituloDeLa() throws Exception {
        api.put("/agenda/google/preferencias", admin, Map.of("mostrarTitulo", false), 200);
        GOOGLE.noGoogle(agenda, la("nascido1", "Nome dado no Google", DIA, "08:00", 30), Instant.now());
        ler();
        GOOGLE.chamadas.clear();

        editar(eventosDe(admin).getFirst(), pedido("16:00", "Só daqui, inventado"));
        ler();

        assertThat(GOOGLE.guardado(agenda, "nascido1").path("summary").asString()).isEqualTo("Nome dado no Google");
        assertThat(GOOGLE.guardado(agenda, "nascido1").path("start").path("dateTime").asString()).contains("T16:00");
        assertThat(GOOGLE.chamadas).noneMatch(c -> c.corpo().contains("Só daqui"));
        assertThat(unico(admin).path("titulo").asString()).isEqualTo("Só daqui, inventado");
    }

    @Test
    void retornoMudadoNoGoogleSoViraPendencia() throws Exception {
        String inscricao = api.post("/inscricoes", admin, Map.of("pedidoId", UUID.randomUUID().toString(), "nome",
                "Interessada Inventada", "whatsapp", "11987654321"), 201).path("id").asString();
        String retorno = api.post("/inscricoes/" + inscricao + "/retornos", admin, Map.of("descricao", "Ligar", "data",
                DIA.toString(), "responsavelId", usuarioId(admin)), 200).path("retornos").get(0).path("id").asString();
        ler();
        ObjectNode movido = GOOGLE.guardado(agenda, hex(retorno)).deepCopy();
        movido.putObject("start").put("date", DIA.plusDays(2).toString());
        movido.putObject("end").put("date", DIA.plusDays(3).toString());
        GOOGLE.noGoogle(agenda, movido, depois());
        ler();

        JsonNode mudanca = api.get("/agenda/google/mudancas", admin, 200).get(0);
        assertThat(mudanca.path("origem").asString()).isEqualTo("RETORNO");
        assertThat(mudanca.path("depois").path("data").asString()).isEqualTo(DIA.plusDays(2).toString());
        assertThat(banco.queryForObject("select data from inscricao_retorno where id = ?::uuid", LocalDate.class, retorno))
                .isEqualTo(DIA);
    }
}
