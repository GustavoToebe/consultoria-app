package br.com.treinos.api.notificacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O sino (V173, V174): cada usuário só vê e marca os próprios avisos, o do aluno nasce no gancho do plano liberado (mesmo texto fixo do
 * push, sem nome), o repetido na mesma hora não duplica, e o comunicado da Central vale só para o público certo, dentro do horário. Ids
 * fictícios; o comunicado é global, então cada teste cria os seus com id próprio e os apaga no fim.
 */
@AutoConfigureMockMvc
class NotificacoesIntegrationTest extends AbstractIntegrationTest {

    private static final String SENTINELA_NOME = "Aluno Sentinela N0t1";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RetencaoDeNotificacoes retencao;
    @Autowired private PushService push;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID adminId;
    private UUID consultoria;
    private UUID alunoId;
    private JsonNode aluno;
    private UUID alunoUsuarioId;
    private final List<UUID> comunicadosCriados = new ArrayList<>();

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        adminId = UUID.fromString(admin.path("usuario").path("id").asString());
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, adminId);
        alunoId = api.criarAluno(admin, SENTINELA_NOME);
        aluno = api.convidarEEntrar(admin, alunoId);
        alunoUsuarioId = UUID.fromString(aluno.path("usuario").path("id").asString());
    }

    @AfterEach
    void limpar() {
        comunicadosCriados.forEach(id -> jdbc.update("delete from comunicado where id = ?", id));
    }

    private UUID comunicado(String publico, Instant publicarEm, Instant expiraEm, boolean encerrado) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into comunicado (id, titulo, resumo, corpo, publico, urgente, publicar_em, expira_em, destino, encerrado_em) "
                + "values (?, 'Manutenção no sábado', 'O app fica fora do ar das 2h às 3h.', 'Texto em **Markdown**.', ?, true, ?, ?, "
                + "'/treinador/novidades', ?)", id, publico, Timestamp.from(publicarEm), expiraEm == null ? null : Timestamp.from(expiraEm),
                encerrado ? Timestamp.from(Instant.now()) : null);
        comunicadosCriados.add(id);
        return id;
    }

    private JsonNode itemDe(JsonNode lista, UUID id) {
        for (JsonNode item : lista.path("itens")) {
            if (id.toString().equals(item.path("id").asString())) {
                return item;
            }
        }
        return null;
    }

    /** O aviso de plano liberado do login (os comunicados globais que outros testes deixem vivos não entram na conta). */
    private UUID idDoPlanoLiberado(JsonNode login) throws Exception {
        for (JsonNode i : api.get("/notificacoes?limite=100", login, 200).path("itens")) {
            if ("PLANO_LIBERADO".equals(i.path("tipo").asString())) {
                return UUID.fromString(i.path("id").asString());
            }
        }
        throw new AssertionError("sem aviso de plano liberado");
    }

    private void liberarPlano() throws Exception {
        api.publicarTreino(admin, alunoId, ApiDeTeste.treino().conteudo());
    }

    @Test
    void planoLiberadoGravaOAvisoDoAlunoComOTextoFixoEORepetidoNaoDuplica() throws Exception {
        liberarPlano();
        liberarPlano();

        JsonNode lista = api.get("/notificacoes", aluno, 200);
        List<JsonNode> planos = new ArrayList<>();
        lista.path("itens").forEach(i -> {
            if ("PLANO_LIBERADO".equals(i.path("tipo").asString())) {
                planos.add(i);
            }
        });
        assertThat(planos).hasSize(1);
        JsonNode item = planos.get(0);
        assertThat(item.path("origem").asString()).isEqualTo("NOTIFICACAO");
        assertThat(item.path("titulo").asString()).isEqualTo("Plano liberado");
        assertThat(item.path("texto").asString()).isEqualTo("Seu novo plano está disponível. Abra o app para ver.");
        assertThat(item.path("destino").asString()).isEqualTo("/aluno/treino");
        assertThat(item.path("lida").asBoolean()).isFalse();
        assertThat(item.toString()).doesNotContain(SENTINELA_NOME);
        // O aluno não tem novidades (são só do treinador).
        assertThat(lista.path("novidades").isNull()).isTrue();
        assertThat(lista.path("naoLidas").asLong()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void marcarComoLidaEIdempotenteEZeraAContagem() throws Exception {
        liberarPlano();
        UUID id = idDoPlanoLiberado(aluno);
        long antes = api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong();
        assertThat(antes).isGreaterThanOrEqualTo(1);

        api.post("/notificacoes/" + id + "/lida", aluno, null, 204);
        api.post("/notificacoes/" + id + "/lida", aluno, null, 204);

        assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isEqualTo(antes - 1);
        assertThat(itemDe(api.get("/notificacoes", aluno, 200), id).path("lida").asBoolean()).isTrue();
        // Marcar de novo não mexe na data da primeira leitura.
        Instant primeira = jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, id).toInstant();
        api.post("/notificacoes/" + id + "/lida", aluno, null, 204);
        assertThat(jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, id).toInstant()).isEqualTo(primeira);
    }

    @Test
    void marcarComoNaoLidaDevolveOAvisoEOComunicadoAContagem() throws Exception {
        liberarPlano();
        UUID aviso = idDoPlanoLiberado(aluno);
        UUID comunicado = comunicado("ALUNO", Instant.now().minus(1, ChronoUnit.HOURS), null, false);
        long antes = api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong();
        for (UUID id : List.of(aviso, comunicado)) {
            api.post("/notificacoes/" + id + "/lida", aluno, null, 204);
            assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isEqualTo(antes - 1);
            // Idempotente, e só o dono desmarca.
            api.delete("/notificacoes/" + id + "/lida", aluno, 204);
            api.delete("/notificacoes/" + id + "/lida", aluno, 204);
            api.delete("/notificacoes/" + id + "/lida", admin, 404);
            assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isEqualTo(antes);
            assertThat(itemDe(api.get("/notificacoes?limite=100", aluno, 200), id).path("lida").asBoolean()).isFalse();
        }
        api.delete("/notificacoes/" + UUID.randomUUID() + "/lida", aluno, 404);
        api.delete("/notificacoes/" + aviso + "/lida", null, 401);
    }

    @Test
    void semPermissaoDoFinanceiroNenhumAvisoDeCobrancaApareceContaNemEMarcado() throws Exception {
        JsonNode membro = membro(Set.of("ALUNO_LER", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"));
        UUID membroId = UUID.fromString(membro.path("usuario").path("id").asString());
        long antes = api.get("/notificacoes/contagem", membro, 200).path("naoLidas").asLong();
        UUID cobranca = aviso(membroId, "COBRANCA_ATRASADA");
        UUID pausa = aviso(membroId, "ACESSO_PAUSADO");
        UUID nota = aviso(membroId, "NOTA_NO_TREINO");

        JsonNode lista = api.get("/notificacoes?limite=100", membro, 200);
        assertThat(itemDe(lista, cobranca)).isNull();
        assertThat(itemDe(lista, pausa)).isNull();
        assertThat(itemDe(lista, nota)).isNotNull();
        assertThat(lista.path("naoLidas").asLong()).isEqualTo(antes + 1);
        assertThat(api.get("/notificacoes/contagem", membro, 200).path("naoLidas").asLong()).isEqualTo(antes + 1);
        api.post("/notificacoes/" + cobranca + "/lida", membro, null, 404);
        api.delete("/notificacoes/" + cobranca + "/lida", membro, 404);
        api.post("/notificacoes/lidas", membro, null, 204);
        assertThat(jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, cobranca)).isNull();
        assertThat(jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, nota)).isNotNull();

        // Quem tem o Financeiro vê o mesmo tipo de aviso.
        UUID doAdmin = aviso(adminId, "COBRANCA_ATRASADA");
        assertThat(itemDe(api.get("/notificacoes?limite=100", admin, 200), doAdmin)).isNotNull();
    }

    @Test
    void semPermissaoDaAtencaoNotaEAtualizacaoNaoAparecem() throws Exception {
        JsonNode membro = membro(Set.of("ALUNO_LER"));
        UUID membroId = UUID.fromString(membro.path("usuario").path("id").asString());
        UUID nota = aviso(membroId, "NOTA_NO_TREINO");
        UUID atencao = aviso(membroId, "ATUALIZACAO_ATENCAO");

        JsonNode lista = api.get("/notificacoes?limite=100", membro, 200);
        assertThat(itemDe(lista, nota)).isNull();
        assertThat(itemDe(lista, atencao)).isNull();
        api.delete("/notificacoes/" + nota + "/lida", membro, 404);
    }

    private UUID aviso(UUID usuarioId, String tipo) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, destino, chave) "
                + "values (?, ?, ?, ?, 'Aviso', 'Texto fixo.', '/treinador/alunos', ?)", id, consultoria, usuarioId, tipo, "teste-" + id);
        return id;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void ninguemMarcaOuVeOAvisoDeOutroUsuarioNemDeOutraConsultoria() throws Exception {
        liberarPlano();
        UUID id = idDoPlanoLiberado(aluno);

        // O treinador da mesma consultoria não é o dono do aviso do aluno: 404, e o aviso continua não lido.
        api.post("/notificacoes/" + id + "/lida", admin, null, 404);
        JsonNode outro = api.novoTreinador();
        api.post("/notificacoes/" + id + "/lida", outro, null, 404);
        assertThat(jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, id)).isNull();
        // Id que não existe também é 404, e a lista do outro treinador não traz o aviso.
        api.post("/notificacoes/" + UUID.randomUUID() + "/lida", aluno, null, 404);
        assertThat(itemDe(api.get("/notificacoes", outro, 200), id)).isNull();
        assertThat(itemDe(api.get("/notificacoes", admin, 200), id)).isNull();
        // "Marcar todas" de outro usuário não toca no aviso do aluno.
        api.post("/notificacoes/lidas", admin, null, 204);
        assertThat(jdbc.queryForObject("select lida_em from notificacao where id = ?", Timestamp.class, id)).isNull();
    }

    @Test
    void semLoginNaoHaSino() throws Exception {
        api.get("/notificacoes", null, 401);
        api.get("/notificacoes/contagem", null, 401);
        api.post("/notificacoes/lidas", null, null, 401);
    }

    @Test
    void comunicadoVaiAoPublicoCertoDentroDoHorarioESomeEncerradoOuExpirado() throws Exception {
        Instant agora = Instant.now();
        UUID paraTreinador = comunicado("TREINADOR", agora.minus(1, ChronoUnit.HOURS), null, false);
        UUID paraAluno = comunicado("ALUNO", agora.minus(1, ChronoUnit.HOURS), agora.plus(1, ChronoUnit.DAYS), false);
        UUID paraTodos = comunicado("TODOS", agora.minus(2, ChronoUnit.HOURS), null, false);
        UUID agendado = comunicado("TODOS", agora.plus(1, ChronoUnit.HOURS), null, false);
        UUID expirado = comunicado("TODOS", agora.minus(2, ChronoUnit.DAYS), agora.minus(1, ChronoUnit.DAYS), false);
        UUID encerrado = comunicado("TODOS", agora.minus(1, ChronoUnit.HOURS), null, true);

        JsonNode doTreinador = api.get("/notificacoes?limite=100", admin, 200);
        assertThat(itemDe(doTreinador, paraTreinador)).isNotNull();
        assertThat(itemDe(doTreinador, paraTodos)).isNotNull();
        assertThat(itemDe(doTreinador, paraAluno)).isNull();
        assertThat(itemDe(doTreinador, agendado)).isNull();
        assertThat(itemDe(doTreinador, expirado)).isNull();
        assertThat(itemDe(doTreinador, encerrado)).isNull();
        JsonNode item = itemDe(doTreinador, paraTreinador);
        assertThat(item.path("origem").asString()).isEqualTo("COMUNICADO");
        assertThat(item.path("tipo").asString()).isEqualTo("COMUNICADO");
        assertThat(item.path("corpo").asString()).isEqualTo("Texto em **Markdown**.");
        assertThat(item.path("urgente").asBoolean()).isTrue();
        assertThat(item.path("destino").asString()).isEqualTo("/treinador/novidades");
        // O treinador recebe o estado das novidades; o aluno, nulo.
        assertThat(doTreinador.path("novidades").path("vistas").isArray()).isTrue();

        JsonNode doAluno = api.get("/notificacoes?limite=100", aluno, 200);
        assertThat(itemDe(doAluno, paraAluno)).isNotNull();
        assertThat(itemDe(doAluno, paraTodos)).isNotNull();
        assertThat(itemDe(doAluno, paraTreinador)).isNull();
        assertThat(doAluno.path("novidades").isNull()).isTrue();

        // O aluno não consegue marcar o comunicado que não é do público dele: 404 igual a inexistente.
        api.post("/notificacoes/" + paraTreinador + "/lida", aluno, null, 404);
        api.post("/notificacoes/" + agendado + "/lida", admin, null, 404);
    }

    @Test
    void leituraDoComunicadoEPorUsuarioEMarcarTodasCobreAvisosEComunicados() throws Exception {
        UUID todos = comunicado("TODOS", Instant.now().minus(1, ChronoUnit.HOURS), null, false);
        long antesDoAluno = api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong();
        long antesDoAdmin = api.get("/notificacoes/contagem", admin, 200).path("naoLidas").asLong();

        api.post("/notificacoes/" + todos + "/lida", admin, null, 204);
        api.post("/notificacoes/" + todos + "/lida", admin, null, 204);
        assertThat(api.get("/notificacoes/contagem", admin, 200).path("naoLidas").asLong()).isEqualTo(antesDoAdmin - 1);
        // A leitura do treinador não vale para o aluno.
        assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isEqualTo(antesDoAluno);
        assertThat(itemDe(api.get("/notificacoes?limite=100", aluno, 200), todos).path("lida").asBoolean()).isFalse();

        liberarPlano();
        assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isGreaterThan(antesDoAluno);
        api.post("/notificacoes/lidas", aluno, null, 204);
        assertThat(api.get("/notificacoes/contagem", aluno, 200).path("naoLidas").asLong()).isZero();
        assertThat(api.get("/notificacoes?limite=100", aluno, 200).path("itens").findValues("lida"))
                .allSatisfy(l -> assertThat(l.asBoolean()).isTrue());
        // Sem alterar nada, marcar todas de novo é só 204.
        api.post("/notificacoes/lidas", aluno, null, 204);
    }

    @Test
    void listaEmPaginasDoMaisNovoParaOMaisAntigoComCursor() throws Exception {
        // Bem no passado: nenhum comunicado de outro teste cai entre estes cinco e o cursor.
        Instant base = Instant.now().minus(400, ChronoUnit.DAYS);
        List<UUID> ids = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            ids.add(comunicado("ALUNO", base.plus(i, ChronoUnit.MINUTES), null, false));
        }
        String corte = base.plus(4, ChronoUnit.MINUTES).plusSeconds(1).toString();
        JsonNode primeira = api.get("/notificacoes?limite=2&antes=" + corte, aluno, 200);
        assertThat(primeira.path("itens")).hasSize(2);
        assertThat(primeira.path("itens").get(0).path("id").asString()).isEqualTo(ids.get(4).toString());
        assertThat(primeira.path("itens").get(1).path("id").asString()).isEqualTo(ids.get(3).toString());
        JsonNode proxima = api.get("/notificacoes?limite=100&antes=" + primeira.path("itens").get(1).path("criadaEm").asString(), aluno, 200);
        List<String> idsDaProxima = new ArrayList<>();
        proxima.path("itens").forEach(i -> idsDaProxima.add(i.path("id").asString()));
        // Os dois da primeira página não voltam, e a ordem é do mais novo ao mais antigo.
        assertThat(idsDaProxima).doesNotContain(primeira.path("itens").get(0).path("id").asString(),
                primeira.path("itens").get(1).path("id").asString());
        List<Instant> datas = new ArrayList<>();
        proxima.path("itens").forEach(i -> datas.add(Instant.parse(i.path("criadaEm").asString())));
        assertThat(datas).isSortedAccordingTo(java.util.Comparator.reverseOrder());
        assertThat(idsDaProxima).contains(ids.get(2).toString(), ids.get(1).toString(), ids.get(0).toString());
    }

    @Test
    void cursorPorDataEIdNaoPerdeNemRepeteItensDeMesmaDataEntreAvisosEComunicados() throws Exception {
        // Mesma data exata (dois avisos da mesma transação e dois comunicados); ids escolhidos para o Java com sinal discordar do Postgres.
        Instant mesmaData = Instant.now().minus(800, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MICROS);
        List<UUID> avisos = List.of(UUID.fromString("f0000000-0000-4000-8000-000000000001"), UUID.fromString("00000000-0000-4000-8000-000000000002"));
        for (UUID id : avisos) {
            jdbc.update("insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, destino, chave, criada_em) "
                    + "values (?, ?, ?, 'PLANO_LIBERADO', 'Plano liberado', 'Texto fixo.', '/aluno/treino', ?, ?)",
                    id, consultoria, alunoUsuarioId, "cursor-" + id, Timestamp.from(mesmaData));
        }
        List<UUID> comunicados = List.of(UUID.fromString("80000000-0000-4000-8000-000000000003"), UUID.fromString("7fffffff-0000-4000-8000-000000000004"));
        for (UUID id : comunicados) {
            jdbc.update("insert into comunicado (id, titulo, resumo, corpo, publico, urgente, publicar_em) values (?, 'Aviso', 'Resumo.', 'Texto.', 'ALUNO', false, ?)",
                    id, Timestamp.from(mesmaData));
            comunicadosCriados.add(id);
        }
        List<String> esperado = new ArrayList<>();
        java.util.stream.Stream.concat(avisos.stream(), comunicados.stream()).map(UUID::toString).sorted(java.util.Comparator.reverseOrder()).forEach(esperado::add);

        // Primeira página só com "antes" (sem id): corte estrito pela data, como sempre.
        String caminho = "/notificacoes?limite=2&antes=" + mesmaData.plusSeconds(1);
        List<String> vistos = new ArrayList<>();
        for (int pagina = 0; pagina < 5; pagina++) {
            JsonNode lista = api.get(caminho, aluno, 200);
            JsonNode itens = lista.path("itens");
            if (itens.isEmpty()) {
                break;
            }
            itens.forEach(i -> vistos.add(i.path("id").asString()));
            JsonNode ultimo = itens.get(itens.size() - 1);
            caminho = "/notificacoes?limite=2&antes=" + ultimo.path("criadaEm").asString() + "&antesId=" + ultimo.path("id").asString();
        }
        assertThat(vistos).containsExactlyElementsOf(esperado);
        // "antes" sem "antesId" continua estrito: nada da mesma data volta.
        assertThat(api.get("/notificacoes?limite=100&antes=" + mesmaData, aluno, 200).path("itens").toString()).doesNotContain(esperado.get(0));
    }

    @Test
    void atencaoDoResponsavelRegistraOSinoMesmoSemPushEOMesmoEventoNaoDuplica() throws Exception {
        jdbc.update("update aluno set responsavel_id = ? where id = ?", adminId, alunoId);
        TransactionTemplate t = new TransactionTemplate(transacoes);
        UUID atualizacaoId = UUID.randomUUID();
        for (int i = 0; i < 2; i++) {
            TenantContext.executarComo(consultoria, () -> {
                t.executeWithoutResult(s -> push.enfileirarAtencaoAoResponsavel(consultoria, alunoId, atualizacaoId));
                return null;
            });
        }
        JsonNode lista = api.get("/notificacoes", admin, 200);
        List<JsonNode> atencao = new ArrayList<>();
        lista.path("itens").forEach(i -> {
            if ("ATUALIZACAO_ATENCAO".equals(i.path("tipo").asString())) {
                atencao.add(i);
            }
        });
        assertThat(atencao).hasSize(1);
        assertThat(atencao.get(0).path("destino").asString()).isEqualTo("/treinador/atualizacoes/" + atualizacaoId);
        assertThat(atencao.get(0).path("texto").asString()).doesNotContain(SENTINELA_NOME);
        // O aluno não recebe o aviso do responsável.
        assertThat(jdbc.queryForObject("select count(*) from notificacao where usuario_id = ? and tipo = 'ATUALIZACAO_ATENCAO'",
                Integer.class, alunoUsuarioId)).isZero();
    }

    @Test
    void notificacaoSaiComOUsuarioEOsLidosAntigosSaemNaRetencao() throws Exception {
        liberarPlano();
        UUID id = idDoPlanoLiberado(aluno);
        api.post("/notificacoes/" + id + "/lida", aluno, null, 204);
        jdbc.update("update notificacao set lida_em = now() - interval '91 days' where id = ?", id);
        retencao.limpar(Instant.now());
        assertThat(jdbc.queryForObject("select count(*) from notificacao where id = ?", Integer.class, id)).isZero();
    }

    @Test
    void naoLidaSoSaiDepoisDe180Dias() throws Exception {
        liberarPlano();
        UUID id = idDoPlanoLiberado(aluno);
        jdbc.update("update notificacao set criada_em = now() - interval '179 days' where id = ?", id);
        retencao.limpar(Instant.now());
        assertThat(jdbc.queryForObject("select count(*) from notificacao where id = ?", Integer.class, id)).isOne();
        jdbc.update("update notificacao set criada_em = now() - interval '181 days' where id = ?", id);
        retencao.limpar(Instant.now());
        assertThat(jdbc.queryForObject("select count(*) from notificacao where id = ?", Integer.class, id)).isZero();
    }
}
