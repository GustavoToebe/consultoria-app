package br.com.treinos.api.tarefas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** Tarefas: de cada membro só as próprias, idempotência, repetição, alcance da pessoa, retenção e privacidade. Dados fictícios. */
@AutoConfigureMockMvc
class TarefaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private RetencaoDeTarefas retencao;
    @Autowired private DataSource fonte;
    private ApiDeTeste api;
    private JsonNode admin;
    private String emailDoAdmin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        emailDoAdmin = ApiDeTeste.emailUnico("treinador");
        admin = api.cadastrarTreinador(emailDoAdmin);
    }

    /**
     * Segura o aluno como a anonimização (trava e marca), solta o pedido e só apaga as tarefas e confirma depois que ele
     * parou na trava: se não parar, gravaria por cima do apagado.
     */
    private void comAAnonimizacaoEmCurso(String aluno, Callable<JsonNode> pedido) throws Exception {
        // A conexão fecha antes do executor: numa falha, o pedido parado é solto em vez de segurar o teste.
        try (ExecutorService outro = Executors.newSingleThreadExecutor(); Connection trava = fonte.getConnection()) {
            trava.setAutoCommit(false);
            var comandos = trava.createStatement();
            var r = comandos.executeQuery("select pg_backend_pid()");
            r.next();
            int pid = r.getInt(1);
            comandos.executeUpdate("update aluno set anonimizado_em = now() where id = '" + UUID.fromString(aluno) + "'");

            var resposta = outro.submit(pedido);
            long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
            while (!resposta.isDone() && System.nanoTime() < limite && banco.queryForObject(
                    "select count(*) from pg_stat_activity where ? = any(pg_blocking_pids(pid))", Integer.class, pid) == 0) {
                Thread.sleep(20);
            }
            assertThat(resposta.isDone()).as("o pedido tem de esperar a trava do aluno").isFalse();

            comandos.executeUpdate("delete from tarefa where aluno_id = '" + aluno + "' or inscricao_id in "
                    + "(select id from inscricao where aluno_id = '" + aluno + "')");
            trava.commit();
            resposta.get(20, TimeUnit.SECONDS);
        }
    }

    private static Map<String, Object> corpo(String titulo, Object... pares) {
        var m = new HashMap<String, Object>();
        m.put("pedidoId", UUID.randomUUID().toString());
        m.put("titulo", titulo);
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return m;
    }

    private JsonNode criar(JsonNode quem, Map<String, Object> corpo) throws Exception {
        return api.post("/tarefas", quem, corpo, 200);
    }

    private static String id(JsonNode n) {
        return n.path("id").asString();
    }

    private JsonNode perfil(boolean trava) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes",
                Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_ALTERAR", "INSCRICAO_LER"), "soAlunosProprios", trava), 200);
    }

    private JsonNode membro(boolean trava) throws Exception {
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", id(perfil(trava))), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private String alunoDe(JsonNode responsavel, String nome) throws Exception {
        return id(api.post("/alunos", admin, Map.of("nome", nome, "responsavelId", responsavel.at("/usuario/id").asString()), 200));
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, login.at("/usuario/id").asString());
    }

    private String interessadoDe(JsonNode login) {
        UUID inscricao = UUID.randomUUID();
        UUID consultoria = consultoriaDe(login);
        banco.update("insert into inscricao(id,consultoria_id,nome,whatsapp,questionario_versao_id,respostas) values (?,?,"
                        + "'Interessado Fictício','45999990000',(select id from questionario_versao where consultoria_id = ? limit 1),'{}'::jsonb)",
                inscricao, consultoria, consultoria);
        return inscricao.toString();
    }

    private long quantas(String condicao, Object... parametros) {
        return banco.queryForObject("select count(*) from tarefa where " + condicao, Long.class, parametros);
    }

    @Test
    void aTarefaVoltaNumaSessaoNovaEReenviarNaoDuplica() throws Exception {
        var pedido = corpo("  Montar o treino novo  ", "data", "2027-03-10", "hora", "18:00", "observacao", "Observação fictícia");
        var criada = criar(admin, pedido);
        assertThat(criada.path("titulo").asString()).isEqualTo("Montar o treino novo");
        assertThat(criada.path("hora").asString()).isEqualTo("18:00");
        assertThat(criada.path("pessoa").isNull()).isTrue();
        assertThat(id(criar(admin, pedido))).isEqualTo(id(criada));

        var outraSessao = api.post("/auth/login", null, Map.of("email", emailDoAdmin, "senha", ApiDeTeste.SENHA), 200);
        var lista = api.get("/tarefas", outraSessao, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).path("observacao").asString()).isEqualTo("Observação fictícia");

        var alterada = api.put("/tarefas/" + id(criada), admin, Map.of("titulo", "Outro título", "versao", 0), 200);
        assertThat(alterada.path("versao").asLong()).isEqualTo(1);
        assertThat(alterada.path("data").isNull()).isTrue();
        assertThat(api.put("/tarefas/" + id(criada), admin, Map.of("titulo", "Velha", "versao", 0), 409).path("codigo").asString())
                .isEqualTo("CONFLITO_EDICAO");
    }

    @Test
    void cadaUmSoVeAsSuasNemOAdministradorVeAsDosOutros() throws Exception {
        var colega = membro(false);
        var pedido = corpo("Do colega");
        var dele = criar(colega, pedido);
        var minha = criar(admin, pedido); // o mesmo pedidoId é de cada dono
        assertThat(id(minha)).isNotEqualTo(id(dele));

        assertThat(api.get("/tarefas", admin, 200)).extracting(ids()).containsExactly(id(minha));
        var outraConsultoria = api.novoTreinador();
        assertThat(api.get("/tarefas", outraConsultoria, 200)).isEmpty();
        for (JsonNode intruso : List.of(admin, outraConsultoria)) {
            api.put("/tarefas/" + id(dele), intruso, Map.of("titulo", "Troca", "versao", 0), 404);
            api.post("/tarefas/" + id(dele) + "/concluir", intruso, null, 404);
            api.post("/tarefas/" + id(dele) + "/reabrir", intruso, null, 404);
        }
        var aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Aluno Fictício"));
        api.get("/tarefas", aluno, 403);
        api.post("/tarefas", aluno, corpo("Do aluno"), 403);
        api.get("/tarefas", null, 401);
    }

    private static java.util.function.Function<JsonNode, Object> ids() {
        return TarefaIntegrationTest::id;
    }

    @Test
    void validaSemRepetirOTexto() throws Exception {
        for (var invalida : List.of(corpo("   "), corpo("x".repeat(201)), corpo("Hora sem dia", "hora", "10:00"),
                corpo("Repete sem dia", "repeticao", "DIARIA"), corpo("Semanal sem dias", "data", "2027-03-10", "repeticao", "SEMANAL"),
                corpo("Duas pessoas", "alunoId", UUID.randomUUID().toString(), "inscricaoId", UUID.randomUUID().toString()),
                corpo("Observação enorme", "observacao", "segredo".repeat(300)))) {
            var erro = api.post("/tarefas", admin, invalida, 422);
            assertThat(erro.toString()).doesNotContain("segredo");
        }
        api.post("/tarefas", admin, Map.of("titulo", "Sem pedido"), 422);
        assertThat(api.get("/tarefas", admin, 200)).isEmpty();
    }

    @Test
    void aPessoaPrecisaEstarNoAlcanceEDepoisFicaSemNomeESemLink() throws Exception {
        var travado = membro(true);
        String meu = alunoDe(travado, "Aluno Próprio Fictício");
        String alheio = alunoDe(admin, "Aluno Alheio Fictício");
        var outraConsultoria = api.novoTreinador();
        String deFora = api.criarAluno(outraConsultoria, "Aluno de Fora Fictício").toString();

        api.post("/tarefas", travado, corpo("T", "alunoId", alheio), 404);
        api.post("/tarefas", admin, corpo("T", "alunoId", deFora), 404);
        api.post("/tarefas", admin, corpo("T", "inscricaoId", interessadoDe(outraConsultoria)), 404);

        var daInscricao = criar(travado, corpo("Mandar o contrato", "inscricaoId", interessadoDe(admin)));
        assertThat(daInscricao.at("/pessoa/tipo").asString()).isEqualTo("INTERESSADO");
        assertThat(daInscricao.at("/pessoa/nome").asString()).isEqualTo("Interessado Fictício");

        var tarefa = criar(travado, corpo("Ajustar a dieta", "alunoId", meu));
        assertThat(tarefa.at("/pessoa/nome").asString()).isEqualTo("Aluno Próprio Fictício");

        banco.update("update aluno set responsavel_id = ?::uuid where id = ?::uuid", admin.at("/usuario/id").asString(), meu);
        var depois = api.get("/tarefas", travado, 200).get(1);
        assertThat(depois.at("/pessoa/tipo").asString()).isEqualTo("ALUNO");
        assertThat(depois.at("/pessoa/id").isNull()).isTrue();
        assertThat(depois.at("/pessoa/nome").isNull()).isTrue();

        // Salvar sem escolher outra pessoa mantém o vínculo que não se vê; concluir e reabrir seguem.
        api.put("/tarefas/" + id(tarefa), travado, Map.of("titulo", "Ajustar a dieta", "versao", 0), 200);
        assertThat(quantas("id = ?::uuid and aluno_id = ?::uuid", id(tarefa), meu)).isEqualTo(1);
        api.post("/tarefas/" + id(tarefa) + "/concluir", travado, null, 200);
    }

    @Test
    void concluirCriaSoAProximaDepoisDeHojeEDesfazerALevaJunto() throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        var tarefa = criar(admin, corpo("Todo dia", "data", hoje.minusDays(3).toString(), "hora", "08:00", "repeticao", "DIARIA"));
        String caminho = "/tarefas/" + id(tarefa);

        assertThat(api.post(caminho + "/concluir", admin, null, 200).path("concluidaEm").isNull()).isFalse();
        api.post(caminho + "/concluir", admin, null, 200);
        var lista = api.get("/tarefas", admin, 200);
        assertThat(lista).hasSize(2);
        assertThat(lista.get(1).path("data").asString()).isEqualTo(hoje.plusDays(1).toString());
        assertThat(lista.get(1).path("hora").asString()).isEqualTo("08:00");

        assertThat(api.post(caminho + "/reabrir", admin, null, 200).path("concluidaEm").isNull()).isTrue();
        api.post(caminho + "/reabrir", admin, null, 200);
        assertThat(api.get("/tarefas", admin, 200)).hasSize(1);

        // A próxima já editada fica, e concluir de novo não cria outra.
        api.post(caminho + "/concluir", admin, null, 200);
        String proxima = id(api.get("/tarefas", admin, 200).get(1));
        api.put("/tarefas/" + proxima, admin, Map.of("titulo", "Mexida", "data", hoje.plusDays(2).toString(), "versao", 0), 200);
        api.post(caminho + "/reabrir", admin, null, 200);
        api.post(caminho + "/concluir", admin, null, 200);
        assertThat(api.get("/tarefas", admin, 200)).hasSize(2);

        var semanal = criar(admin, corpo("Semanal", "data", hoje.toString(), "repeticao", "SEMANAL",
                "diasDaSemana", List.of(hoje.getDayOfWeek().name())));
        api.post("/tarefas/" + id(semanal) + "/concluir", admin, null, 200);
        var ultima = api.get("/tarefas", admin, 200).get(3);
        assertThat(ultima.path("data").asString()).isEqualTo(hoje.plusWeeks(1).toString());
        assertThat(ultima.path("diasDaSemana").get(0).asString()).isEqualTo(hoje.getDayOfWeek().name());
    }

    @Test
    void criarDuranteAAnonimizacaoEsperaERecusa() throws Exception {
        String aluno = alunoDe(admin, "Aluno Fictício");

        comAAnonimizacaoEmCurso(aluno, () -> api.post("/tarefas", admin, corpo("T", "alunoId", aluno), 409));

        assertThat(quantas("aluno_id = ?::uuid", aluno)).isZero();
    }

    @Test
    void concluirDuranteAAnonimizacaoNaoDeixaAProxima() throws Exception {
        String direto = alunoDe(admin, "Aluno Direto Fictício");
        String daInscricao = alunoDe(admin, "Aluno Inscrito Fictício");
        String inscricao = interessadoDe(admin);
        var tarefaDireta = criar(admin, corpo("T", "alunoId", direto, "data", "2027-03-10", "repeticao", "DIARIA"));
        var tarefaDaInscricao = criar(admin, corpo("T", "inscricaoId", inscricao, "data", "2027-03-10", "repeticao", "DIARIA"));
        banco.update("update inscricao set situacao = 'ACEITA', aluno_id = ?::uuid where id = ?::uuid", daInscricao, inscricao);

        comAAnonimizacaoEmCurso(direto, () -> api.post("/tarefas/" + id(tarefaDireta) + "/concluir", admin, null, 404));
        comAAnonimizacaoEmCurso(daInscricao, () -> api.post("/tarefas/" + id(tarefaDaInscricao) + "/concluir", admin, null, 404));

        assertThat(quantas("consultoria_id = ?", consultoriaDe(admin))).isZero();
    }

    @Test
    void concluidaSaiDepoisDeNoventaDias() throws Exception {
        var velha = criar(admin, corpo("Velha"));
        var recente = criar(admin, corpo("Recente"));
        var aberta = criar(admin, corpo("Aberta"));
        Instant agora = Instant.now();
        for (var t : List.of(velha, recente)) api.post("/tarefas/" + id(t) + "/concluir", admin, null, 200);
        banco.update("update tarefa set concluida_em = ? where id = ?::uuid",
                OffsetDateTime.ofInstant(agora.minus(Duration.ofDays(91)), ZoneOffset.UTC), id(velha));
        banco.update("update tarefa set concluida_em = ? where id = ?::uuid",
                OffsetDateTime.ofInstant(agora.minus(Duration.ofDays(89)), ZoneOffset.UTC), id(recente));

        retencao.limpar(agora);

        assertThat(api.get("/tarefas", admin, 200)).extracting(ids()).containsExactly(id(recente), id(aberta));
    }

    @Test
    void exportacaoLevaSoAsDeQuemExportaEAnonimizarApagaAsLigadasDeTodos() throws Exception {
        var colega = membro(false);
        String nome = "Aluno Exportado Fictício";
        String aluno = alunoDe(admin, nome);
        criar(admin, corpo("Minha sobre o aluno", "alunoId", aluno));
        criar(colega, corpo("Do colega sobre o aluno", "alunoId", aluno));
        criar(colega, corpo("Do colega sem aluno"));
        // A inscrição que virou o aluno: sai na exportação e a tarefa vai embora com ela.
        String inscricao = interessadoDe(admin);
        criar(admin, corpo("Minha sobre a inscrição", "inscricaoId", inscricao));
        banco.update("update inscricao set situacao = 'ACEITA', aluno_id = ?::uuid where id = ?::uuid", aluno, inscricao);

        var exportado = api.get("/alunos/" + aluno + "/exportacao", admin, 200).at("/tarefas/itens");
        assertThat(exportado).extracting(t -> t.path("titulo").asString())
                .containsExactly("Minha sobre o aluno", "Minha sobre a inscrição");

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);

        UUID consultoria = consultoriaDe(admin);
        assertThat(quantas("consultoria_id = ?", consultoria)).isEqualTo(1);
        api.post("/tarefas", admin, corpo("Depois", "alunoId", aluno), 409);
    }
}
