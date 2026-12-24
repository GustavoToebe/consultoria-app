package br.com.treinos.api.gamificacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A gamificação pela API: o registro do aluno rende XP e emblema depois do commit, reenviar não duplica, reabrir desconta, o
 * ranking é só de quem escolheu (sem menor), a carga inicial é silenciosa e nada vaza entre consultorias. Só dados fictícios.
 */
@AutoConfigureMockMvc
class GamificacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MotorDeGamificacao motor;
    @Autowired private GamificacaoAlunoRepository estados;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID ana;
    private UUID beto;
    private JsonNode loginAna;
    private JsonNode loginBeto;
    private ApiDeTeste.TreinoDeTeste treino;
    private String versao;
    private final UUID registro = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        ana = api.criarAluno(admin, "Ana Fictícia Patente");
        beto = api.criarAluno(admin, "Beto Fictício Patente");
        loginAna = api.convidarEEntrar(admin, ana);
        loginBeto = api.convidarEEntrar(admin, beto);
        treino = ApiDeTeste.treino();
        api.publicarTreino(admin, ana, treino.conteudo());
        versao = api.get("/aluno/painel", loginAna, 200).get("treino").get("versaoId").asString();
    }

    private void concluir(boolean concluida, Instant quando) throws Exception {
        Map<String, Object> sessao = new LinkedHashMap<>();
        sessao.put("id", registro.toString());
        sessao.put("planoVersaoId", versao);
        sessao.put("sessaoUid", treino.sessaoUid().toString());
        sessao.put("data", hoje.toString());
        sessao.put("concluida", concluida);
        if (concluida) {
            sessao.put("resultado", "COMPLETA");
        }
        sessao.put("alteradoNoAparelhoEm", quando.toString());
        api.post("/aluno/sessoes-concluidas", loginAna, Map.of("registros", List.of(sessao)), 200);
    }

    private long xp() throws Exception {
        return api.get("/aluno/gamificacao", loginAna, 200).get("xp").asLong();
    }

    private int contar(String sql, UUID id) {
        return jdbc.queryForObject(sql, Integer.class, id);
    }

    @Test
    void treinoRendeXpEEmblemaSemDuplicarEReabrirDesconta() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        // Treino 10 + semana cumprida 20 + "Primeira de muitas" 15 + "Semana fechada" 15.
        assertThat(xp()).isEqualTo(60);
        JsonNode novidades = api.get("/aluno/gamificacao/novidades", loginAna, 200);
        assertThat(novidades.get("emblemas").valueStream().map(e -> e.get("tipo").asString()))
                .contains("PRIMEIRO_TREINO", "SEMANAS_1");
        // Ganhos no mesmo cálculo: mesmo instante, para a ordem na tela não depender do relógio.
        assertThat(contar("select count(distinct conquistada_em) from conquista_aluno where aluno_id = ?", ana)).isEqualTo(1);
        String avisos = "select count(*) from notificacao n join aluno a on a.usuario_id = n.usuario_id "
                + "where a.id = ? and n.tipo = 'EMBLEMAS'";
        int aposOPrimeiro = contar(avisos, ana);
        assertThat(aposOPrimeiro).isPositive();

        concluir(true, Instant.now());
        assertThat(xp()).isEqualTo(60);
        assertThat(contar(avisos, ana)).isEqualTo(aposOPrimeiro);

        api.post("/aluno/gamificacao/novidades/vistas", loginAna, Map.of(), 204);
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("emblemas")).isEmpty();

        concluir(false, Instant.now().plusSeconds(5));
        assertThat(xp()).isEqualTo(30);
        assertThat(contar("select count(*) from conquista_aluno where aluno_id = ?", ana)).isEqualTo(2);
    }

    @Test
    void recordeAntigoSoComFeederContinuaComXpNoRecalculo() throws Exception {
        LocalDate primeiro = hoje.minusDays(9);
        LocalDate segundo = hoje.minusDays(7);
        api.post("/aluno/execucoes/lote", loginAna, Map.of("registros", List.of(feeder(primeiro, "40"), feeder(segundo, "50"))), 200);
        // Datas fixas, dos dois lados do corte de 25/12/2026: o teste não depende do dia em que roda.
        jdbc.update("update execucao_serie set data = date '2026-12-10' where aluno_id = ? and data = ?", ana, primeiro);
        jdbc.update("update execucao_serie set data = date '2026-12-12' where aluno_id = ? and data = ?", ana, segundo);
        String recordes = "select count(*) from xp_lancamento where aluno_id = ? and origem = 'RECORDE'";
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, ana);
        for (int i = 0; i < 2; i++) {
            TenantContext.executarComo(consultoria, () -> {
                motor.reconciliar(ana, MotorDeGamificacao.Modo.REPARO);
                return null;
            });
            assertThat(contar(recordes, ana)).isEqualTo(1);
        }
    }

    private Map<String, Object> feeder(LocalDate data, String carga) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", UUID.randomUUID().toString());
        s.put("planoVersaoId", versao);
        s.put("sessaoUid", treino.sessaoUid().toString());
        s.put("exercicioUid", treino.exercicioUid().toString());
        s.put("serieUid", treino.fsUid().toString());
        s.put("data", data.toString());
        s.put("carga", carga);
        s.put("repeticoes", 3);
        s.put("concluida", true);
        s.put("alteradoNoAparelhoEm", Instant.now().toString());
        return s;
    }

    @Test
    void motorNaoDesfazAEscolhaGravadaDepoisDaLeitura() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        jdbc.update("update gamificacao_aluno set xp_total = 0 where aluno_id = ?", ana);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, ana);

        TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(s -> {
            assertThat(estados.findById(ana)).isPresent();
            jdbc.update("update gamificacao_aluno set participa_do_ranking = true where aluno_id = ?", ana);
            motor.reconciliar(ana, MotorDeGamificacao.Modo.REPARO);
            return null;
        }));

        Map<String, Object> linha = jdbc.queryForMap(
                "select participa_do_ranking, xp_total from gamificacao_aluno where aluno_id = ?", ana);
        assertThat(linha).containsEntry("participa_do_ranking", true).containsEntry("xp_total", 60L);
    }

    @Test
    void pushContaTodosOsEmblemasAindaNaoVistos() throws Exception {
        api.put("/aluno/push-token", loginAna,
                Map.of("token", "ExponentPushToken[" + UUID.randomUUID() + "]", "plataforma", "ANDROID"), 204);
        // Um emblema de antes, ainda não visto, que o treino de hoje não rende.
        jdbc.update("insert into conquista_aluno (id, consultoria_id, aluno_id, tipo, conquistada_em) "
                + "select ?, consultoria_id, id, 'SECRETO_ANO_INTEIRO', now() from aluno where id = ?", UUID.randomUUID(), ana);
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());

        assertThat(contar("select count(*) from conquista_aluno where aluno_id = ? and visto_em is null", ana)).isEqualTo(3);
        assertThat(jdbc.queryForObject("select p.corpo from push_envio p join aluno a on a.usuario_id = p.usuario_id "
                + "where a.id = ? and p.tipo = 'EMBLEMAS'", String.class, ana)).isEqualTo("Você ganhou 3 emblemas.");
    }

    @Test
    void cargaInicialESilenciosa() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        jdbc.update("delete from conquista_aluno where aluno_id = ?", ana);
        jdbc.update("delete from xp_lancamento where aluno_id = ?", ana);
        jdbc.update("delete from gamificacao_aluno where aluno_id = ?", ana);

        assertThat(xp()).isEqualTo(60);
        JsonNode novidades = api.get("/aluno/gamificacao/novidades", loginAna, 200);
        assertThat(novidades.get("emblemas")).isEmpty();
        assertThat(novidades.get("conquistasAtualizadas").asBoolean()).isTrue();
    }

    @Test
    void rankingSoDeQuemEscolheuESemMenor() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(15), beto);
        api.put("/aluno/gamificacao/ranking/participacao", loginBeto, Map.of("participa", true), 422);
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(30), ana);
        assertThat(api.get("/aluno/gamificacao/ranking", loginAna, 200).get("primeiros")).isEmpty();

        api.put("/aluno/gamificacao/ranking/participacao", loginAna, Map.of("participa", true), 204);
        JsonNode ranking = api.get("/aluno/gamificacao/ranking", loginAna, 200);
        assertThat(ranking.get("primeiros")).hasSize(1);
        assertThat(ranking.get("voce").get("posicao").asInt()).isEqualTo(1);
        assertThat(ranking.get("voce").get("xp").asLong()).isEqualTo(60);
        assertThat(api.get("/aluno/gamificacao/ranking", loginBeto, 200).get("primeiros")).isEmpty();

        for (String mes : List.of("+999999999-01", "-999999999-01", "2026-13")) {
            assertThat(api.get("/aluno/gamificacao/ranking?mes=" + mes, loginAna, 422).toString()).contains("MES_INVALIDO");
        }
    }

    @Test
    void treinadorVeADoProprioAlunoEOutraConsultoriaRecebe404() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        JsonNode ficha = api.get("/alunos/" + ana + "/gamificacao", admin, 200);
        assertThat(ficha.get("resumo").get("patente").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(ficha.get("emblemas")).hasSize(54);
        api.get("/alunos/" + ana + "/gamificacao", api.novoTreinador(), 404);

        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", true), 200);
        assertThat(api.get("/aluno/gamificacao", loginAna, 200).get("ativa").asBoolean()).isFalse();
        assertThat(api.get("/aluno/gamificacao/emblemas", loginAna, 200)).isEmpty();
    }
}
