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

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Google Agenda, só ida (V700), contra um Google de mentira local: ligar (state de uso único, do mesmo membro e
 * consultoria), o que sai do app (só o tipo no título, nunca nome de aluno nem observação), criar, remarcar, cancelar,
 * excluir e anonimizar pela fila, reenvio quando o Google falha, acesso retirado, agenda apagada, desligar e membro
 * desativado. Só dados fictícios; o job é chamado à mão.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class GoogleAgendaIntegrationTest extends AbstractIntegrationTest {

    private static final GoogleDeMentira GOOGLE = new GoogleDeMentira();
    private static final String OBSERVACAO = "Observação fictícia da equipe";
    private static final String NOME_DO_ALUNO = "Zuleica Fictícia";
    private static final String LINK = "https://meet.google.com/abc-defg-hij";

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
    private UUID aluno;
    private final List<UUID> consultorias = new ArrayList<>();

    @BeforeEach
    void preparar() throws Exception {
        GOOGLE.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = novoTreinador();
        aluno = api.criarAluno(admin, NOME_DO_ALUNO);
    }

    /** O banco é compartilhado e o job olha todas as consultorias: não deixa conexão para o próximo teste. */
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

    private String estadoDe(JsonNode login) throws Exception {
        String url = api.post("/agenda/google/autorizacao", login, Map.of(), 200).path("url").asString();
        return url.substring(url.indexOf("&state=") + "&state=".length());
    }

    private JsonNode concluir(JsonNode login, String estado, int status) throws Exception {
        return api.post("/agenda/google/conexao", login, Map.of("codigo", "codigo-ficticio", "estado", estado), status);
    }

    /** Liga a conta e devolve o id da agenda criada no Google de mentira. */
    private String conectar(JsonNode login) throws Exception {
        assertThat(concluir(login, estadoDe(login), 200).path("situacao").asString()).isEqualTo("CONECTADA");
        return conexao(login).get("agenda_id").toString();
    }

    private Map<String, Object> conexao(JsonNode login) {
        return banco.queryForMap("select * from google_agenda_conexao where usuario_id = ?::uuid", usuarioId(login));
    }

    private int conexoes(JsonNode login) {
        return banco.queryForObject("select count(*) from google_agenda_conexao where usuario_id = ?::uuid", Integer.class,
                usuarioId(login));
    }

    private int naFila(JsonNode login) {
        return banco.queryForObject("select count(*) from google_agenda_fila where consultoria_id = ?", Integer.class,
                consultoriaDe(login));
    }

    private String situacao(JsonNode login) throws Exception {
        return api.get("/agenda/google", login, 200).path("situacao").asString();
    }

    private Map<String, Object> pedido(JsonNode responsavel, String hora) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("alunoIds", List.of(aluno));
        corpo.put("responsavelId", usuarioId(responsavel));
        corpo.put("data", LocalDate.now(Fuso.BRASILIA).plusDays(10).toString());
        corpo.put("hora", hora);
        corpo.put("duracaoMinutos", 60);
        corpo.put("local", "Sala 2");
        corpo.put("observacao", OBSERVACAO);
        corpo.put("tipo", "CONSULTA");
        corpo.put("linkChamada", LINK);
        return corpo;
    }

    private JsonNode marcar(JsonNode responsavel, String hora) throws Exception {
        return api.post("/agenda/compromissos", admin, pedido(responsavel, hora), 200);
    }

    private JsonNode remarcar(JsonNode c, JsonNode responsavel, String hora) throws Exception {
        Map<String, Object> corpo = pedido(responsavel, hora);
        corpo.put("versao", c.path("versao").asLong());
        return api.put("/agenda/compromissos/" + c.path("id").asString(), admin, corpo, 200);
    }

    private JsonNode cancelar(JsonNode c, boolean cancelado) throws Exception {
        return api.post("/agenda/compromissos/" + c.path("id").asString() + "/situacao", admin,
                Map.of("cancelado", cancelado, "versao", c.path("versao").asLong()), 200);
    }

    private static String evento(String agenda, JsonNode c) {
        return agenda + "/" + c.path("id").asString().replace("-", "");
    }

    private void vencerEspera(JsonNode login) {
        UUID consultoria = consultoriaDe(login);
        banco.update("update google_agenda_fila set proxima_tentativa = now() where consultoria_id = ?", consultoria);
        banco.update("update google_agenda_conexao set proxima_tentativa = now() where consultoria_id = ?", consultoria);
    }

    // ---- testes ----

    @Test
    void conectarCopiaOsFuturosSoComOTipoNoTituloEGuardaOTokenCifrado(CapturedOutput saida) throws Exception {
        JsonNode c = marcar(admin, "09:00");
        assertThat(api.get("/eu", admin, 200).path("googleAgendaHabilitado").asBoolean()).isTrue();
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");

        String url = api.post("/agenda/google/autorizacao", admin, Map.of(), 200).path("url").asString();
        assertThat(url).contains("client_id=cliente-ficticio-so-de-teste", "access_type=offline", "prompt=consent",
                "scope=" + URLEncoder.encode(GoogleCliente.ESCOPO, StandardCharsets.UTF_8))
                .containsPattern("redirect_uri=http[^&]*%2Ftreinador%2Fgoogle-agenda&")
                .doesNotContain("segredo");
        concluir(admin, url.substring(url.indexOf("&state=") + "&state=".length()), 200);

        assertThat(conexao(admin).get("token_cifrado").toString()).doesNotContain("renovacao-ficticia");
        assertThat(banco.queryForObject("select count(*) from auditoria where consultoria_id = ? "
                + "and acao = 'GOOGLE_AGENDA_CONECTADA'", Integer.class, consultoriaDe(admin))).isEqualTo(1);
        job.rodar();

        String agenda = conexao(admin).get("agenda_id").toString();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));
        List<GoogleDeMentira.Chamada> criados = GOOGLE.chamadas("POST", "/events");
        assertThat(criados).hasSize(1);
        JsonNode enviado = json.readTree(criados.getFirst().corpo());
        assertThat(enviado.path("summary").asString()).isEqualTo("Consulta");
        assertThat(enviado.path("location").asString()).isEqualTo("Sala 2");
        assertThat(enviado.path("description").asString()).isEqualTo("Link da chamada: " + LINK);
        assertThat(enviado.path("start").path("dateTime").asString()).contains("T09:00").endsWith("-03:00");
        assertThat(GOOGLE.chamadas).allSatisfy(chamada -> assertThat(chamada.corpo())
                .doesNotContain("Zuleica", "Observa", "attendees"));
        assertThat(naFila(admin)).isZero();
        assertThat(saida.getAll()).doesNotContain("renovacao-ficticia", "acesso-ficticio");
    }

    @Test
    void oStateEDeUsoUnicoEDoMesmoMembroEConsultoria() throws Exception {
        JsonNode membro = outroMembro();
        JsonNode outraConsultoria = novoTreinador();
        String estado = estadoDe(admin);

        for (JsonNode intruso : List.of(membro, outraConsultoria)) {
            assertThat(concluir(intruso, estado, 422).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_PEDIDO_VENCIDO");
        }
        assertThat(GOOGLE.chamadas).isEmpty();

        concluir(admin, estado, 200);
        assertThat(concluir(admin, estado, 422).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_PEDIDO_VENCIDO");

        String vencido = estadoDe(membro);
        banco.update("update google_agenda_conexao set estado_expira_em = now() - interval '1 minute' "
                + "where usuario_id = ?::uuid", usuarioId(membro));
        assertThat(concluir(membro, vencido, 422).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_PEDIDO_VENCIDO");
        assertThat(situacao(membro)).isEqualTo("DESCONECTADA");
        assertThat(situacao(outraConsultoria)).isEqualTo("DESCONECTADA");
    }

    @Test
    void semAPermissaoDeAgendaNoGoogleNadaEConectado() throws Exception {
        GOOGLE.escopo = "openid";
        assertThat(concluir(admin, estadoDe(admin), 422).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_SEM_PERMISSAO");
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");
        assertThat(conexao(admin).get("token_cifrado")).isNull();
    }

    @Test
    void criarRemarcarCancelarTrocarDeResponsavelEExcluirSeguemParaOGoogle() throws Exception {
        String agenda = conectar(admin);
        JsonNode outra = novoTreinador();
        conectar(outra);
        GOOGLE.chamadas.clear();

        JsonNode c = marcar(admin, "09:00");
        assertThat(GOOGLE.chamadas).as("nada de HTTP dentro da transação do compromisso").isEmpty();
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));

        c = remarcar(c, admin, "14:30");
        GOOGLE.chamadas.clear();
        job.rodar();
        assertThat(GOOGLE.chamadas("PUT", "/events/")).singleElement()
                .satisfies(chamada -> assertThat(chamada.corpo()).contains("T14:30"));
        assertThat(GOOGLE.chamadas("POST", "/events")).isEmpty();

        c = cancelar(c, true);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();

        c = cancelar(c, false);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));

        c = remarcar(c, outroMembro(), "14:30");
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();

        c = remarcar(c, admin, "14:30");
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));
        c = cancelar(c, true);
        // Excluir só depois de o aluno ver o aviso do cancelamento.
        banco.update("update aviso_compromisso set visto_em = now() where consultoria_id = ?", consultoriaDe(admin));
        api.delete("/agenda/compromissos/" + c.path("id").asString() + "?versao=" + c.path("versao").asLong(), admin, 204);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(naFila(admin)).isZero();
        assertThat(naFila(outra)).isZero();
    }

    @Test
    void falhaDoGoogleNaoAtrapalhaOCompromissoEEReenviada() throws Exception {
        String agenda = conectar(admin);
        GOOGLE.fora = true;
        JsonNode c = marcar(admin, "09:00");
        job.rodar();
        Map<String, Object> linha = banco.queryForMap("select tentativas, reservado_ate, proxima_tentativa > now() as depois "
                + "from google_agenda_fila where consultoria_id = ?", consultoriaDe(admin));
        assertThat(linha).containsEntry("tentativas", 1).containsEntry("depois", true).containsEntry("reservado_ate", null);

        GOOGLE.fora = false;
        vencerEspera(admin);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));
        assertThat(naFila(admin)).isZero();
    }

    @Test
    void acessoRetiradoOuAgendaApagadaNoGooglePedemParaConectarDeNovo() throws Exception {
        conectar(admin);
        GOOGLE.acessoRetirado = true;
        marcar(admin, "09:00");
        job.rodar();
        assertThat(situacao(admin)).isEqualTo("REVOGADO");
        assertThat(conexao(admin).get("token_cifrado")).isNull();
        assertThat(naFila(admin)).isZero();

        GOOGLE.acessoRetirado = false;
        conectar(admin);
        GOOGLE.agendaSumiu = true;
        job.rodar();
        assertThat(situacao(admin)).isEqualTo("AGENDA_APAGADA");
        assertThat(conexao(admin).get("token_cifrado")).isNull();
        assertThat(naFila(admin)).isZero();
    }

    @Test
    void desconectarApagaAAgendaRevogaEApagaOToken() throws Exception {
        conectar(admin);
        api.delete("/agenda/google/conexao", admin, 204);
        assertThat(GOOGLE.chamadas("DELETE", "/calendars/agenda-")).hasSize(1);
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(conexoes(admin)).isZero();
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");
        api.delete("/agenda/google/conexao", admin, 204);
    }

    @Test
    void comOGoogleForaParaNaHoraEOJobTerminaDeDesconectar() throws Exception {
        conectar(admin);
        GOOGLE.fora = true;
        api.delete("/agenda/google/conexao", admin, 204);
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");
        marcar(admin, "09:00");
        assertThat(naFila(admin)).isZero();
        assertThat(conexoes(admin)).isEqualTo(1);

        GOOGLE.fora = false;
        vencerEspera(admin);
        job.rodar();
        assertThat(conexoes(admin)).isZero();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(GOOGLE.eventos).isEmpty();
    }

    @Test
    void membroDesativadoTemAContaDesligadaPeloJob() throws Exception {
        JsonNode membro = outroMembro();
        conectar(membro);
        String perfilId = api.get("/eu", admin, 200).path("perfil").path("id").asString();
        api.put("/usuarios/" + usuarioId(membro), admin,
                Map.of("nome", "Membro fictício", "perfilId", perfilId, "ativo", false), 200);

        job.rodar();

        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(conexoes(membro)).isZero();
    }

    @Test
    void anonimizarOAlunoTiraOEventoDoGoogle() throws Exception {
        conectar(admin);
        marcar(admin, "09:00");
        job.rodar();
        assertThat(GOOGLE.eventos).hasSize(1);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", NOME_DO_ALUNO), 200);
        job.rodar();

        assertThat(GOOGLE.eventos).isEmpty();
    }

    @Test
    void quemNaoVeAAgendaNaoConectaEDeixaDeReceberOsEventos() throws Exception {
        JsonNode membro = outroMembro();
        conectar(membro);
        JsonNode c = marcar(membro, "09:00");
        job.rodar();
        assertThat(GOOGLE.eventos).hasSize(1);

        String semAgenda = api.post("/perfis", admin, Map.of("nome", "Sem agenda", "permissoes", List.of(), "ativo", true),
                200).path("id").asString();
        banco.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", semAgenda, usuarioId(membro));
        api.get("/agenda/google", membro, 403);
        api.post("/agenda/google/autorizacao", membro, Map.of(), 403);

        remarcar(c, membro, "10:00");
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
    }
}
