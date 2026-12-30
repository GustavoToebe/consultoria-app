package br.com.treinos.api.gamificacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doReturn;

/**
 * As temporadas pela API, com o relógio marcado: a transição por data, a Pré-temporada pela regra antiga, o fechamento de 72 h, o
 * histórico sem duplicar, o fim de temporada, os avisos, o isolamento e o perfil reservado. O treino entra direto no banco (a API
 * recusa data futura) e o motor roda à mão. Só dados fictícios.
 */
@AutoConfigureMockMvc
class TemporadaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MotorDeGamificacao motor;
    @Autowired private RotinaDaGamificacao rotina;
    @Autowired private GamificacaoService servico;
    @Autowired private PlatformTransactionManager transacoes;
    @MockitoSpyBean private RelogioDaGamificacao relogio;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID ana;
    private UUID beto;
    private UUID consultoria;
    private JsonNode loginAna;
    private JsonNode loginBeto;
    private ApiDeTeste.TreinoDeTeste treino;
    private UUID versao;

    @BeforeEach
    void preparar() throws Exception {
        agora("2026-12-30T10:00:00-03:00");
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        ana = api.criarAluno(admin, "Ana Fictícia Temporada");
        beto = api.criarAluno(admin, "Beto Fictício Temporada");
        loginAna = api.convidarEEntrar(admin, ana);
        loginBeto = api.convidarEEntrar(admin, beto);
        api.aceitarTermos(loginAna, loginBeto);
        // Um treino de dia fixo por semana: meta 1.
        treino = ApiDeTeste.treino();
        api.publicarTreino(admin, ana, treino.conteudo());
        versao = UUID.fromString(api.get("/aluno/painel", loginAna, 200).get("treino").get("versaoId").asString());
        consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, ana);
    }

    private void agora(String quando) {
        doReturn(OffsetDateTime.parse(quando).toInstant()).when(relogio).agora();
    }

    private void treinou(String dia) {
        jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, "
                        + "resultado, alterado_no_aparelho_em) values (?, ?, ?, ?, ?, ?, true, 'COMPLETA', ?)", UUID.randomUUID(),
                consultoria, ana, versao, treino.sessaoUid(), LocalDate.parse(dia), java.sql.Timestamp.from(Instant.now()));
    }

    private void calcular() {
        TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(s -> {
            motor.reconciliar(ana, MotorDeGamificacao.Modo.EVENTO);
            return null;
        }));
    }

    private JsonNode resumo() throws Exception {
        return api.get("/aluno/gamificacao", loginAna, 200);
    }

    private JsonNode historico() throws Exception {
        return api.get("/aluno/gamificacao/temporadas", loginAna, 200).get("itens");
    }

    private Map<String, Object> linha(int temporada) {
        return jdbc.queryForMap("select * from temporada_aluno where aluno_id = ? and temporada = ?", ana, temporada);
    }

    private int linhas(UUID aluno) {
        return jdbc.queryForObject("select count(*) from temporada_aluno where aluno_id = ?", Integer.class, aluno);
    }

    private List<String> sino() {
        return jdbc.queryForList("select n.texto from notificacao n join aluno a on a.usuario_id = n.usuario_id "
                + "where a.id = ? and n.titulo = 'Temporada' order by n.criada_em, n.texto", String.class, ana);
    }

    @Test
    void antesDaDataValeARegraAtualEDepoisAPreTemporadaGuardaOQueOAlunoTinha() throws Exception {
        treinou("2026-12-28");
        calcular();
        JsonNode antes = resumo();
        assertThat(antes.get("modo").asString()).isEqualTo("PERMANENTE");
        assertThat(antes.get("temporada").isNull()).isTrue();
        // Treino 10 + semana 20 + dois emblemas comuns de 15.
        assertThat(antes.get("xp").asLong()).isEqualTo(60);
        assertThat(historico()).isEmpty();
        assertThat(linhas(ana)).isZero();

        agora("2027-01-05T10:00:00-03:00");
        rotina.conferirTodos();
        rotina.conferirTodos();
        JsonNode depois = resumo();
        assertThat(depois.get("modo").asString()).isEqualTo("TEMPORADA");
        assertThat(depois.get("temporada").get("nome").asString()).isEqualTo("Temporada 1 · 2027");
        assertThat(depois.get("temporada").get("diasRestantes").asInt()).isEqualTo(89);
        assertThat(depois.get("xp").asLong()).isZero();
        assertThat(depois.get("patente").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(depois.get("patente").get("divisao").asInt()).isEqualTo(3);
        assertThat(api.get("/aluno/gamificacao/extrato", loginAna, 200).get("itens")).isEmpty();
        assertThat(api.get("/aluno/gamificacao/emblemas", loginAna, 200).valueStream().mapToInt(e -> e.get("xp").asInt()).sum())
                .isZero();
        assertThat(historico()).hasSize(1);
        JsonNode pre = historico().get(0);
        assertThat(pre.get("nome").asString()).isEqualTo("Pré-temporada 2026");
        assertThat(pre.get("xp").asLong()).isEqualTo(60);
        assertThat(pre.get("rank").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(pre.get("semanasCumpridas").asInt()).isEqualTo(1);
        assertThat(pre.get("treinos").asInt()).isEqualTo(1);
        assertThat(pre.get("encerrada").asBoolean()).isFalse();
        // Beto não treinou: não ganha linha.
        assertThat(linhas(ana)).isEqualTo(1);
        assertThat(linhas(beto)).isZero();

        // Treino sem internet dentro das 72 h entra; depois delas, não.
        treinou("2026-12-21");
        calcular();
        assertThat(linha(20260)).containsEntry("treinos", 2);
        agora("2027-01-07T00:00:00-03:00");
        treinou("2026-12-14");
        calcular();
        assertThat(linha(20260)).containsEntry("treinos", 2);
        assertThat(historico().get(0).get("encerrada").asBoolean()).isTrue();
    }

    @Test
    void aTemporadaFechaDepoisDe72HorasENaoMudaMais() throws Exception {
        agora("2027-01-05T10:00:00-03:00");
        treinou("2027-01-04");
        calcular();
        // 70 do treino (meta 1) e 20 da semana; emblema não dá XP.
        assertThat(resumo().get("xp").asLong()).isEqualTo(90);
        assertThat(linha(20271)).containsEntry("xp", 90L).containsEntry("treinos", 1).containsEntry("semanas_cumpridas", 1);

        // Já na temporada 2 e ainda dentro das 72 h da 1.
        agora("2027-04-07T23:00:00-03:00");
        assertThat(resumo().get("xp").asLong()).isZero();
        treinou("2027-03-29");
        calcular();
        assertThat(linha(20271)).containsEntry("xp", 180L).containsEntry("treinos", 2).containsEntry("patente", "BRONZE");

        agora("2027-04-08T00:00:00-03:00");
        treinou("2027-03-22");
        jdbc.update("update sessao_concluida set concluida = false, resultado = null where aluno_id = ? and data = ?", ana,
                LocalDate.parse("2027-01-04"));
        calcular();
        rotina.conferirTodos();
        rotina.conferirTodos();
        assertThat(linha(20271)).containsEntry("xp", 180L).containsEntry("treinos", 2);
        assertThat(linhas(ana)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select coalesce(sum(pontos), 0) from xp_lancamento where aluno_id = ? and data >= ?",
                Integer.class, ana, LocalDate.parse("2027-01-04"))).isEqualTo(180);
    }

    @Test
    void publicacaoAtrasadaContaTudoDesdeOInicio() throws Exception {
        treinou("2027-01-04");
        treinou("2027-04-05");
        agora("2027-05-01T10:00:00-03:00");

        rotina.conferirTodos();

        assertThat(linha(20271)).containsEntry("xp", 90L);
        assertThat(linha(20272)).containsEntry("xp", 90L);
        assertThat(linhas(ana)).isEqualTo(2);
        assertThat(resumo().get("xp").asLong()).isEqualTo(90);
    }

    @Test
    void avisaFaltandoSeteDiasENoResultadoEMostraOFimUmaVezComAMoldura() throws Exception {
        agora("2027-01-05T10:00:00-03:00");
        treinou("2027-01-04");
        calcular();
        agora("2027-03-27T10:00:00-03:00");
        rotina.avisarTemporada();
        assertThat(sino()).isEmpty();
        agora("2027-03-28T10:00:00-03:00");
        rotina.avisarTemporada();
        rotina.avisarTemporada();
        assertThat(sino()).containsExactly("A Temporada 1 · 2027 termina em 7 dias.");

        agora("2027-04-06T10:00:00-03:00");
        rotina.avisarTemporada();
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("fimDeTemporada").isNull()).isTrue();
        api.put("/aluno/gamificacao/moldura", loginAna, Map.of("usar", true), 422);

        agora("2027-04-08T10:00:00-03:00");
        rotina.avisarTemporada();
        rotina.avisarTemporada();
        assertThat(sino()).containsExactlyInAnyOrder("A Temporada 1 · 2027 termina em 7 dias.",
                "O resultado da Temporada 1 · 2027 saiu.");

        JsonNode fim = api.get("/aluno/gamificacao/novidades", loginAna, 200).get("fimDeTemporada");
        assertThat(fim.get("encerrada").get("codigo").asInt()).isEqualTo(20271);
        assertThat(fim.get("nova").get("codigo").asInt()).isEqualTo(20272);
        String comemorada = "/aluno/gamificacao/temporada/comemorada";
        assertThat(api.post(comemorada, loginAna, Map.of(), 200).get("fimDeTemporada").isNull()).isFalse();
        assertThat(api.post(comemorada, loginAna, Map.of(), 200).get("fimDeTemporada").isNull()).isTrue();
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("fimDeTemporada").isNull()).isTrue();

        assertThat(resumo().get("molduraDaTemporada").get("emUso").asBoolean()).isFalse();
        api.put("/aluno/gamificacao/moldura", loginAna, Map.of("usar", true), 204);
        JsonNode moldura = resumo().get("molduraDaTemporada");
        assertThat(moldura.get("emUso").asBoolean()).isTrue();
        assertThat(moldura.get("temporada").asString()).isEqualTo("Temporada 1 · 2027");
        assertThat(moldura.get("rank").get("codigo").asString()).isEqualTo("FERRO");
    }

    @Test
    void colegaVeOsRanksSemXpEReservadoOutraConsultoriaEDesligadaNaoVeemNada() throws Exception {
        agora("2027-01-05T10:00:00-03:00");
        treinou("2027-01-04");
        calcular();
        agora("2027-04-08T10:00:00-03:00");
        calcular();
        jdbc.update("update aluno set data_nascimento = ?, perfil_reservado = false where id = ?", LocalDate.parse("1990-01-01"),
                ana);
        UUID usuario = jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, ana);
        String perfil = "/aluno/comunidade/perfis/" + usuario;

        JsonNode visto = api.get(perfil, loginBeto, 200);
        assertThat(visto.get("patente").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(visto.get("temporadas")).hasSize(1);
        assertThat(visto.get("temporadas").get(0).propertyNames()).containsExactlyInAnyOrder("codigo", "nome", "rank");
        jdbc.update("update aluno set perfil_reservado = true where id = ?", ana);
        assertThat(api.get(perfil, loginBeto, 200).propertyNames()).doesNotContain("patente", "temporadas", "molduraDaTemporada");

        JsonNode outra = api.novoTreinador();
        api.get("/alunos/" + ana + "/gamificacao", outra, 404);
        assertThat(api.get("/alunos/" + ana + "/gamificacao", admin, 200).get("temporadas").get("itens")).hasSize(1);
        assertThat(api.get("/consultoria/gamificacao/regras", outra, 200).get("patentes").get(0).get("total").asInt()).isZero();

        // O filtro por patente é o da temporada atual: o XP gravado de outra temporada não conta.
        jdbc.update("update gamificacao_aluno set xp_total = 200, temporada = 20271 where aluno_id = ?", ana);
        assertThat(api.get("/alunos?patente=BRONZE", admin, 200).get("total").asInt()).isZero();
        jdbc.update("update gamificacao_aluno set temporada = 20272 where aluno_id = ?", ana);
        assertThat(api.get("/alunos?patente=BRONZE", admin, 200).get("total").asInt()).isEqualTo(1);

        TenantContext.executarComo(consultoria, () -> {
            assertThat(servico.exportar(ana).temporadas()).extracting(GamificacaoDtos.TemporadaDoHistorico::codigo)
                    .containsExactly(20271);
            return null;
        });

        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", true), 200);
        assertThat(historico()).isEmpty();
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("fimDeTemporada").isNull()).isTrue();
        rotina.avisarTemporada();
        assertThat(sino()).isEmpty();

        api.patch("/alunos/" + ana + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + ana + "/anonimizar", admin, Map.of("nomeConfirmado", "Ana Fictícia Temporada"), 200);
        assertThat(linhas(ana)).isZero();
    }

    @Test
    void rankingDaTemporadaOuDoMes() throws Exception {
        agora("2027-02-10T10:00:00-03:00");
        treinou("2027-01-04");
        treinou("2027-02-08");
        calcular();
        jdbc.update("update aluno set data_nascimento = ? where id = ?", LocalDate.parse("1990-01-01"), ana);
        jdbc.update("update aluno set perfil_reservado = false where id = ?", ana);
        api.put("/aluno/gamificacao/ranking/participacao", loginAna, Map.of("participa", true), 204);

        JsonNode temporada = api.get("/aluno/gamificacao/ranking?periodo=TEMPORADA", loginAna, 200);
        assertThat(temporada.get("periodo").asString()).isEqualTo("TEMPORADA");
        assertThat(temporada.get("voce").get("xp").asLong()).isEqualTo(180);
        JsonNode mes = api.get("/aluno/gamificacao/ranking?periodo=MES", loginAna, 200);
        assertThat(mes.get("voce").get("xp").asLong()).isEqualTo(90);
        api.get("/aluno/gamificacao/ranking?periodo=ANO", loginAna, 422);
        // No perfil, o período é o em vigor: a temporada.
        JsonNode noPerfil = perfilDaAna().get("ranking");
        assertThat(noPerfil.get("periodo").asString()).isEqualTo("TEMPORADA");
        assertThat(noPerfil.get("xp").asLong()).isEqualTo(180);
        assertThat(noPerfil.get("preTemporada").asBoolean()).isFalse();
    }

    @Test
    void rankingDeJaneiroAntesDaTransicaoContaDesdeODiaPrimeiro() throws Exception {
        agora("2027-01-02T10:00:00-03:00");
        treinou("2027-01-01");
        calcular();
        jdbc.update("update aluno set data_nascimento = ? where id = ?", LocalDate.parse("1990-01-01"), ana);
        jdbc.update("update aluno set perfil_reservado = false where id = ?", ana);
        api.put("/aluno/gamificacao/ranking/participacao", loginAna, Map.of("participa", true), 204);

        JsonNode mes = api.get("/aluno/gamificacao/ranking?periodo=MES", loginAna, 200);
        assertThat(mes.get("voce").get("xp").asLong()).isEqualTo(resumo().get("xp").asLong()).isPositive();
        // Antes da virada o perfil já é o da Pré-temporada, como a lista.
        JsonNode noPerfil = perfilDaAna().get("ranking");
        assertThat(noPerfil.get("periodo").asString()).isEqualTo("TEMPORADA");
        assertThat(noPerfil.get("xp").asLong()).isEqualTo(mes.get("voce").get("xp").asLong());
    }

    @Test
    void naPreTemporadaOsDoisRankingsValemComOMesmoEloEOMesmoFiltro() throws Exception {
        agora("2027-01-02T10:00:00-03:00");
        treinou("2026-12-21");
        treinou("2027-01-01");
        calcular();
        jdbc.update("update aluno set data_nascimento = ?, perfil_reservado = false where id in (?, ?)",
                LocalDate.parse("1990-01-01"), ana, beto);

        // Quem olha é o Beto: sem o aviso visto, a Ana não aparece em nenhuma das duas.
        assertThat(nasDuasListas(loginBeto)).containsExactly(0, 0);
        api.post("/aluno/gamificacao/ranking/aviso/visto", loginAna, Map.of(), 204);
        assertThat(nasDuasListas(loginBeto)).containsExactly(1, 1);

        JsonNode pre = api.get("/aluno/gamificacao/ranking?periodo=TEMPORADA", loginAna, 200);
        JsonNode mes = api.get("/aluno/gamificacao/ranking?periodo=MES", loginAna, 200);
        assertThat(pre.get("periodo").asString()).isEqualTo("TEMPORADA");
        assertThat(pre.get("mes").isNull()).isTrue();
        assertThat(pre.get("preTemporada").asBoolean()).isTrue();
        assertThat(mes.get("preTemporada").asBoolean()).isTrue();
        // Pré-temporada: dezembro e janeiro, a conta do elo. Mês: só janeiro.
        assertThat(pre.get("voce").get("xp").asLong()).isEqualTo(resumo().get("xp").asLong());
        assertThat(mes.get("voce").get("xp").asLong()).isPositive().isLessThan(pre.get("voce").get("xp").asLong());
        assertThat(mes.get("voce").get("patente")).isEqualTo(pre.get("voce").get("patente"));
        // Sem "periodo" (app antigo) segue o mês.
        assertThat(api.get("/aluno/gamificacao/ranking", loginAna, 200).get("periodo").asString()).isEqualTo("MES");
        assertThat(perfilDaAna().get("ranking").get("xp").asLong()).isEqualTo(pre.get("voce").get("xp").asLong());
        assertThat(perfilDaAna().get("ranking").get("preTemporada").asBoolean()).isTrue();

        jdbc.update("update aluno set perfil_reservado = true where id = ?", ana);
        assertThat(nasDuasListas(loginBeto)).containsExactly(0, 0);

        agora("2027-02-01T10:00:00-03:00");
        assertThat(api.get("/aluno/gamificacao/ranking?periodo=TEMPORADA", loginAna, 200).get("preTemporada").asBoolean())
                .isFalse();
    }

    private List<Integer> nasDuasListas(JsonNode login) throws Exception {
        return List.of(api.get("/aluno/gamificacao/ranking?periodo=TEMPORADA", login, 200).get("primeiros").size(),
                api.get("/aluno/gamificacao/ranking?periodo=MES", login, 200).get("primeiros").size());
    }

    private JsonNode perfilDaAna() throws Exception {
        return api.get("/aluno/comunidade/perfis/" + jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, ana),
                loginAna, 200);
    }
}
