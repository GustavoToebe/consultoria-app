package br.com.treinos.api.googleagenda;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.security.OpaqueTokenGenerator;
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
 * Google Agenda, só ida (V233 e V235), contra um Google de mentira local: ligar (state de uso único, do mesmo membro e
 * consultoria), o que sai do app (só o tipo no título, nunca nome de aluno nem observação), criar, remarcar, cancelar,
 * excluir e anonimizar pela fila, evento pessoal e retorno de interessado, reenvio quando o Google falha, acesso retirado, agenda apagada, desligar e membro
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
    @Autowired private GoogleAgendaRepositorio repositorio;
    @Autowired private ContaLocalRepositorio contas;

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
        consultorias.forEach(c -> {
            banco.update("delete from google_agenda_conexao where consultoria_id = ?", c);
            banco.update("delete from direitos_locais where consultoria_id = ?", c);
        });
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

    private void tirarDaAgenda(JsonNode membro) throws Exception {
        String semAgenda = api.post("/perfis", admin, Map.of("nome", "Sem agenda", "permissoes", List.of(), "ativo", true),
                200).path("id").asString();
        banco.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", semAgenda, usuarioId(membro));
    }

    private void direitos(JsonNode login, String situacao, boolean liberado) {
        contas.gravarDireitos(new DireitosLocais(consultoriaDe(login), UUID.randomUUID(), 1, situacao, liberado, null, null,
                "PAGO", "Pago", Map.of(), List.of(), Instant.now(), "ISENTO", 0, 0, 0, null));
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

    private static String hex(Object id) {
        return id.toString().replace("-", "");
    }

    /** O último corpo gravado no Google para o item {@code id}. */
    private JsonNode enviado(Object id) {
        String marca = "\"id\":\"" + hex(id) + "\"";
        return json.readTree(GOOGLE.chamadas.stream().filter(c -> c.corpo().contains(marca)).toList().getLast().corpo());
    }

    private static List<String> recorrencia(JsonNode evento) {
        List<String> linhas = new ArrayList<>();
        evento.path("recurrence").forEach(l -> linhas.add(l.asString()));
        return linhas;
    }

    private String agendaPessoal() throws Exception {
        return api.post("/agenda/agendas", admin, Map.of("nome", "Pessoal", "cor", "AZUL"), 200).path("id").asString();
    }

    private Map<String, Object> pedidoDeEvento(String agendaPessoal, LocalDate data, String hora, String titulo) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("agendaId", agendaPessoal);
        corpo.put("titulo", titulo);
        corpo.put("descricao", OBSERVACAO);
        corpo.put("local", "Sala 3");
        corpo.put("data", data.toString());
        corpo.put("diaInteiro", hora == null);
        if (hora != null) {
            corpo.put("hora", hora);
            corpo.put("duracaoMinutos", 60);
        }
        return corpo;
    }

    private JsonNode alterarOcorrencia(JsonNode serie, Map<String, Object> corpo, LocalDate ocorrencia) throws Exception {
        String id = serie.path("id").asString();
        corpo.put("versao", api.get("/agenda/eventos/" + id, admin, 200).path("versao").asLong());
        return api.put("/agenda/eventos/" + id + "?escopo=ESTA&ocorrencia=" + ocorrencia, admin, corpo, 200);
    }

    private void excluirEvento(JsonNode evento, String escopo, LocalDate ocorrencia) throws Exception {
        String id = evento.path("id").asString();
        long versao = api.get("/agenda/eventos/" + id, admin, 200).path("versao").asLong();
        api.delete("/agenda/eventos/" + id + "?versao=" + versao + "&escopo=" + escopo
                + (ocorrencia == null ? "" : "&ocorrencia=" + ocorrencia), admin, 204);
    }

    private Object excecao(JsonNode serie, LocalDate dia) {
        return banco.queryForObject("select id from evento_agenda_excecao where evento_id = ?::uuid and data_original = ?",
                UUID.class, serie.path("id").asString(), dia);
    }

    // ---- testes ----

    @Test
    void comOTituloDesligadoEventoPessoalVaiComoCompromissoComARegraDaSerie() throws Exception {
        LocalDate dia = LocalDate.now(Fuso.BRASILIA).plusDays(10);
        String pessoal = agendaPessoal();
        Map<String, Object> semanal = pedidoDeEvento(pessoal, dia, "09:00", "Dentista fictício");
        semanal.put("repeticao", Map.of("tipo", "SEMANAL", "diasDaSemana", List.of(dia.getDayOfWeek().name()), "vezes", 4));
        JsonNode serie = api.post("/agenda/eventos", admin, semanal, 200);
        JsonNode inteiro = api.post("/agenda/eventos", admin, pedidoDeEvento(pessoal, dia.plusDays(1), null, "Folga fictícia"),
                200);
        api.post("/agenda/eventos", admin, pedidoDeEvento(pessoal, dia.minusDays(20), "08:00", "Passado fictício"), 200);

        String agenda = conectar(admin);
        api.put("/agenda/google/preferencias", admin, Map.of("mostrarTitulo", false), 200);
        job.rodar();

        String daSerie = agenda + "/" + hex(serie.path("id").asString());
        String doInteiro = agenda + "/" + hex(inteiro.path("id").asString());
        assertThat(GOOGLE.eventos).containsExactlyInAnyOrder(daSerie, doInteiro);
        String byday = dia.getDayOfWeek().name().substring(0, 2);
        JsonNode enviada = enviado(serie.path("id").asString());
        assertThat(enviada.path("summary").asString()).isEqualTo("Compromisso");
        assertThat(enviada.path("location").asString()).isEqualTo("Sala 3");
        assertThat(enviada.has("description")).isFalse();
        assertThat(enviada.path("start").path("dateTime").asString()).isEqualTo(dia + "T09:00:00-03:00");
        assertThat(enviada.path("start").path("timeZone").asString()).isEqualTo("America/Sao_Paulo");
        assertThat(recorrencia(enviada)).containsExactly("RRULE:FREQ=WEEKLY;BYDAY=" + byday + ";COUNT=4");
        JsonNode diaTodo = enviado(inteiro.path("id").asString());
        assertThat(diaTodo.path("start").path("date").asString()).isEqualTo(dia.plusDays(1).toString());
        assertThat(diaTodo.path("end").path("date").asString()).isEqualTo(dia.plusDays(2).toString());
        assertThat(diaTodo.has("recurrence")).isFalse();

        // Remarcada: sai da série e vai à parte. Excluída: só data de exceção. Só o título mudado: nada muda no Google.
        LocalDate remarcada = dia.plusWeeks(1);
        alterarOcorrencia(serie, pedidoDeEvento(pessoal, remarcada, "14:00", "Dentista fictício"), remarcada);
        excluirEvento(serie, "ESTA", dia.plusWeeks(2));
        alterarOcorrencia(serie, pedidoDeEvento(pessoal, dia.plusWeeks(3), "09:00", "Outro título fictício"), dia.plusWeeks(3));
        job.rodar();
        Object excecao = excecao(serie, remarcada);
        assertThat(GOOGLE.eventos).containsExactlyInAnyOrder(daSerie, doInteiro, agenda + "/" + hex(excecao));
        assertThat(recorrencia(enviado(serie.path("id").asString()))).hasSize(3).contains(
                "EXDATE;TZID=America/Sao_Paulo:" + remarcada.format(DateTimeFormatter.BASIC_ISO_DATE) + "T090000",
                "EXDATE;TZID=America/Sao_Paulo:" + dia.plusWeeks(2).format(DateTimeFormatter.BASIC_ISO_DATE) + "T090000");
        assertThat(enviado(excecao).path("summary").asString()).isEqualTo("Compromisso");
        assertThat(enviado(excecao).path("start").path("dateTime").asString()).isEqualTo(remarcada + "T14:00:00-03:00");

        excluirEvento(serie, "TODAS", null);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(doInteiro);

        // Excluir a agenda pessoal leva os eventos (cascade) e tira do Google.
        api.delete("/agenda/agendas/" + pessoal + "?versao=" + api.get("/agenda/agendas", admin, 200).get(0).path("versao")
                .asLong(), admin, 204);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(naFila(admin)).isZero();
        assertThat(GOOGLE.chamadas).allSatisfy(chamada -> assertThat(chamada.corpo())
                .doesNotContain("fictíci", "Dentista", "Folga", "Observa", "attendees"));
    }

    @Test
    void serieComOPrimeiroDiaExcluidoEORestoCortadoSaiDoGoogle() throws Exception {
        LocalDate dia = LocalDate.now(Fuso.BRASILIA).plusDays(10);
        String agenda = conectar(admin);
        Map<String, Object> diaria = pedidoDeEvento(agendaPessoal(), dia, "09:00", "Série fictícia");
        diaria.put("repeticao", Map.of("tipo", "DIARIA"));
        JsonNode serie = api.post("/agenda/eventos", admin, diaria, 200);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(agenda + "/" + hex(serie.path("id").asString()));

        excluirEvento(serie, "ESTA", dia);
        excluirEvento(serie, "SEGUINTES", dia.plusDays(1));
        job.rodar();

        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(naFila(admin)).isZero();
    }

    @Test
    void serieComTodasAsOcorrenciasRemarcadasSaiDoGoogleEAsRemarcadasFicam() throws Exception {
        LocalDate dia = LocalDate.now(Fuso.BRASILIA).plusDays(10);
        String agenda = conectar(admin);
        String pessoal = agendaPessoal();
        Map<String, Object> duas = pedidoDeEvento(pessoal, dia, "09:00", "Série fictícia");
        duas.put("repeticao", Map.of("tipo", "DIARIA", "vezes", 2));
        JsonNode serie = api.post("/agenda/eventos", admin, duas, 200);
        job.rodar();

        for (LocalDate d : List.of(dia, dia.plusDays(1))) {
            alterarOcorrencia(serie, pedidoDeEvento(pessoal, d, "14:00", "Série fictícia"), d);
        }
        job.rodar();

        assertThat(GOOGLE.eventos).containsExactlyInAnyOrder(agenda + "/" + hex(excecao(serie, dia)),
                agenda + "/" + hex(excecao(serie, dia.plusDays(1))));
        assertThat(naFila(admin)).isZero();
    }

    @Test
    void retornoDeInteressadoVaiComoDiaInteiroParaOResponsavelSoEnquantoEstiverPendente() throws Exception {
        LocalDate dia = LocalDate.now(Fuso.BRASILIA).plusDays(10);
        JsonNode inscricao = api.post("/inscricoes", admin, Map.of("pedidoId", UUID.randomUUID().toString(),
                "nome", "Interessada Inventada", "whatsapp", "11987654321"), 201);
        String id = inscricao.path("id").asString();
        api.post("/inscricoes/" + id + "/retornos", admin, Map.of("descricao", "Ligar para Zuleica", "data",
                dia.toString()), 200);
        // Retorno antigo, sem responsável (o novo nasce com quem marcou).
        banco.update("update inscricao_retorno set responsavel_id = null where inscricao_id = ?::uuid", id);
        JsonNode marcado = api.post("/inscricoes/" + id + "/retornos", admin, Map.of("descricao", "Ligar para Zuleica",
                "data", dia.toString(), "responsavelId", usuarioId(admin)), 200);
        JsonNode retorno = null;
        for (JsonNode r : marcado.path("retornos")) {
            if (!r.path("responsavelId").isNull()) {
                retorno = r;
            }
        }
        String retornoId = retorno.path("id").asString();

        String agenda = conectar(admin);
        job.rodar();

        String noGoogle = agenda + "/" + hex(retornoId);
        assertThat(GOOGLE.eventos).as("o retorno sem responsável não vai").containsExactly(noGoogle);
        JsonNode enviada = enviado(retornoId);
        assertThat(enviada.path("summary").asString()).isEqualTo("Retorno");
        assertThat(enviada.path("start").path("date").asString()).isEqualTo(dia.toString());
        assertThat(enviada.path("end").path("date").asString()).isEqualTo(dia.plusDays(1).toString());
        assertThat(enviada.has("location")).isFalse();
        assertThat(enviada.has("description")).isFalse();

        JsonNode membro = outroMembro();
        JsonNode trocado = api.put("/inscricoes/retornos/" + retornoId, admin, Map.of("descricao", "Ligar", "data",
                dia.toString(), "responsavelId", usuarioId(membro), "versao", retorno.path("versao").asLong()), 200);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        api.put("/inscricoes/retornos/" + retornoId, admin, Map.of("descricao", "Ligar", "data", dia.toString(),
                "responsavelId", usuarioId(admin), "versao", versaoDoRetorno(trocado, retornoId)), 200);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(noGoogle);

        JsonNode encerrada = api.post("/inscricoes/" + id + "/encerrar", admin, Map.of("situacao", "RECUSADA", "motivo",
                "PRECO", "versao", api.get("/inscricoes/" + id, admin, 200).path("versao").asLong()), 200);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        JsonNode reaberta = api.post("/inscricoes/" + id + "/reabrir", admin, Map.of("motivo", "Voltou.", "versao",
                encerrada.path("versao").asLong()), 200);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(noGoogle);

        api.post("/inscricoes/retornos/" + retornoId + "/concluir", admin,
                Map.of("versao", versaoDoRetorno(reaberta, retornoId)), 200);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(naFila(admin)).isZero();
        assertThat(GOOGLE.chamadas).allSatisfy(chamada -> assertThat(chamada.corpo())
                .doesNotContain("Zuleica", "Interessada", "Ligar", "11987654321", "attendees"));
    }

    private static long versaoDoRetorno(JsonNode detalhe, String retornoId) {
        for (JsonNode r : detalhe.path("retornos")) {
            if (r.path("id").asString().equals(retornoId)) {
                return r.path("versao").asLong();
            }
        }
        throw new AssertionError("Retorno ausente do detalhe.");
    }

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
        assertThat(situacao(membro)).isEqualTo("NAO_TERMINOU");
        assertThat(situacao(outraConsultoria)).isEqualTo("DESCONECTADA");
    }

    @Test
    void autorizacaoVencidaOuRecusadaMostraQueAConexaoNaoTerminou() throws Exception {
        estadoDe(admin);
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");
        banco.update("update google_agenda_conexao set estado_expira_em = now() - interval '1 minute' "
                + "where usuario_id = ?::uuid", usuarioId(admin));
        assertThat(situacao(admin)).isEqualTo("NAO_TERMINOU");

        String recusado = estadoDe(admin);
        assertThat(situacao(admin)).isEqualTo("DESCONECTADA");
        api.post("/agenda/google/recusa", admin, Map.of("motivo", "access_denied"), 200);
        assertThat(situacao(admin)).isEqualTo("NAO_TERMINOU");
        concluir(admin, recusado, 422);

        conectar(admin);
        // Recusa atrasada de outra aba não mexe em quem já está ligado.
        api.post("/agenda/google/recusa", admin, Map.of("motivo", "access_denied"), 200);
        assertThat(situacao(admin)).isEqualTo("CONECTADA");
    }

    @Test
    void semAPermissaoDeAgendaNoGoogleNadaEConectado() throws Exception {
        GOOGLE.escopo = "openid";
        assertThat(concluir(admin, estadoDe(admin), 422).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_SEM_PERMISSAO");
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(situacao(admin)).isEqualTo("NAO_TERMINOU");
        assertThat(conexao(admin).get("token_cifrado")).isNull();
    }

    /** O aviso de privacidade diz que a plataforma não recebe o e-mail da conta: o evento devolvido inteiro o traria. */
    @Test
    void nenhumaChamadaAoCalendarioTrazPessoaNemDescricao() throws Exception {
        conectar(admin);
        marcar(admin, "09:00");
        job.rodar();
        GOOGLE.acessoRetirado = true;
        marcar(admin, "10:00");
        job.rodar();
        GOOGLE.acessoRetirado = false;
        conectar(admin);
        var aoCalendario = GOOGLE.chamadas.stream()
                .filter(c -> c.caminho().startsWith("/calendar/") && !"DELETE".equals(c.metodo())).toList();
        assertThat(aoCalendario).extracting(GoogleDeMentira.Chamada::metodo).contains("GET", "POST", "PUT");
        assertThat(aoCalendario).allSatisfy(c -> {
            if ("GET".equals(c.metodo()) && c.caminho().endsWith("/events")) {
                assertThat(c.consulta()).contains("fields=items")
                        .doesNotContain("creator", "organizer", "attendees", "description");
            } else {
                assertThat(c.consulta()).isEqualTo("fields=id");
            }
        });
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
        assertThat(conexao(admin).get("agenda_id")).isNotNull();
        assertThat(naFila(admin)).as("a agenda continua no Google: o que mudou fica anotado").isEqualTo(1);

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
        assertThat(situacao(admin)).isEqualTo("DESCONECTANDO");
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
        assertThat(conexoes(membro)).isZero();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
    }

    @Test
    void reconectarDuranteOEncerramentoERecusadoENaoPerdeOTokenAntigo() throws Exception {
        String agenda = conectar(admin);
        assertThat(api.post("/agenda/google/autorizacao", admin, Map.of(), 409).path("codigo").asString())
                .isEqualTo("GOOGLE_AGENDA_EM_USO");
        GOOGLE.fora = true;
        api.delete("/agenda/google/conexao", admin, 204);
        Object token = conexao(admin).get("token_cifrado");
        api.post("/agenda/google/autorizacao", admin, Map.of(), 409);

        // Um pedido que já estava no ar: o state existe, mas concluir também é recusado, antes de falar com o Google.
        banco.update("update google_agenda_conexao set estado_hash = ?, estado_expira_em = now() + interval '5 minutes' "
                + "where usuario_id = ?::uuid", OpaqueTokenGenerator.hash("estado-ficticio"), usuarioId(admin));
        GOOGLE.fora = false;
        GOOGLE.chamadas.clear();
        assertThat(concluir(admin, "estado-ficticio", 409).path("codigo").asString()).isEqualTo("GOOGLE_AGENDA_EM_USO");
        assertThat(GOOGLE.chamadas).isEmpty();
        assertThat(repositorio.conectar(consultoriaDe(admin), (UUID) conexao(admin).get("id"), "outro", "outra"))
                .isFalse();
        assertThat(conexao(admin)).containsEntry("token_cifrado", token).containsEntry("agenda_id", agenda);

        vencerEspera(admin);
        job.rodar();
        assertThat(conexoes(admin)).isZero();
        assertThat(conectar(admin)).isNotEqualTo(agenda);
    }

    @Test
    void quemPerdeuAAgendaAindaDesligaAPropriaConta() throws Exception {
        JsonNode membro = outroMembro();
        conectar(membro);
        tirarDaAgenda(membro);

        api.delete("/agenda/google/conexao", null, 401);
        api.delete("/agenda/google/conexao", membro, 204);

        assertThat(conexoes(membro)).isZero();
    }

    @Test
    void consultoriaSuspensaSoParaDeEnviarECanceladaEncerra() throws Exception {
        String agenda = conectar(admin);
        JsonNode c = marcar(admin, "09:00");
        direitos(admin, "BLOQUEADA", false);
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(naFila(admin)).isEqualTo(1);
        assertThat(conexoes(admin)).isEqualTo(1);

        direitos(admin, "ATIVA", true);
        job.rodar();
        assertThat(GOOGLE.eventos).containsExactly(evento(agenda, c));

        banco.update("update direitos_locais set situacao = 'CANCELADA', acesso_liberado = false where consultoria_id = ?",
                consultoriaDe(admin));
        job.rodar();
        assertThat(conexoes(admin)).isZero();
        assertThat(GOOGLE.eventos).isEmpty();
        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
    }

    @Test
    void naPrimeiraFalhaDoGoogleORestoDaConexaoNemETentado() throws Exception {
        conectar(admin);
        marcar(admin, "09:00");
        marcar(admin, "11:00");
        marcar(admin, "13:00");
        GOOGLE.calendarioFora = true;
        GOOGLE.chamadas.clear();

        job.rodar();

        assertThat(GOOGLE.chamadas("PUT", "/events/")).hasSize(1);
        assertThat(banco.queryForList("select tentativas from google_agenda_fila where consultoria_id = ?", Integer.class,
                consultoriaDe(admin))).containsExactly(1, 1, 1);
    }

    @Test
    void depoisDeTodasAsTentativasATelaMostraAFalha() throws Exception {
        conectar(admin);
        marcar(admin, "09:00");
        banco.update("update google_agenda_fila set tentativas = ? where consultoria_id = ?",
                GoogleAgendaSincronizacao.TENTATIVAS - 1, consultoriaDe(admin));
        GOOGLE.calendarioFora = true;

        job.rodar();

        assertThat(naFila(admin)).isZero();
        assertThat(situacao(admin)).isEqualTo("FALHA_NO_ENVIO");
        assertThat(conexao(admin).get("token_cifrado")).isNotNull();
    }

    @Test
    void aoDesistirDeEncerrarRevogaAntesDeApagarOToken() throws Exception {
        conectar(admin);
        GOOGLE.calendarioFora = true;
        api.delete("/agenda/google/conexao", admin, 204);
        assertThat(GOOGLE.chamadas("POST", "/revoke")).isEmpty();
        banco.update("update google_agenda_conexao set tentativas = ? where consultoria_id = ?",
                GoogleAgendaService.TENTATIVAS_DE_ENCERRAR - 1, consultoriaDe(admin));
        vencerEspera(admin);

        job.rodar();

        assertThat(GOOGLE.chamadas("POST", "/revoke")).hasSize(1);
        assertThat(conexoes(admin)).isZero();
    }

    @Test
    void acessoRetiradoReaproveitaAAgendaEAcertaOQueMudouNaFalta() throws Exception {
        String agenda = conectar(admin);
        JsonNode cancelado = marcar(admin, "09:00");
        JsonNode trocado = marcar(admin, "11:00");
        job.rodar();
        assertThat(GOOGLE.eventos).hasSize(2);

        GOOGLE.acessoRetirado = true;
        cancelar(cancelado, true);
        job.rodar();
        assertThat(situacao(admin)).isEqualTo("REVOGADO");
        remarcar(trocado, outroMembro(), "11:00");

        GOOGLE.acessoRetirado = false;
        GOOGLE.chamadas.clear();
        assertThat(conectar(admin)).isEqualTo(agenda);
        assertThat(GOOGLE.chamadas).noneMatch(chamada -> chamada.caminho().endsWith("/calendars"));
        job.rodar();
        assertThat(GOOGLE.eventos).isEmpty();

        // Se a agenda sumiu enquanto isso (404), outra é criada.
        GOOGLE.acessoRetirado = true;
        marcar(admin, "15:00");
        job.rodar();
        GOOGLE.acessoRetirado = false;
        GOOGLE.agendaSumiu = true;
        assertThat(conectar(admin)).isNotEqualTo(agenda);
    }
}
