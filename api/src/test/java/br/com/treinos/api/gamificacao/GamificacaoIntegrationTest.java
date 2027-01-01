package br.com.treinos.api.gamificacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.contratos.TravaPorContrato;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.gamificacao.regras.Temporada;
import br.com.treinos.api.web.Fuso;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;

/**
 * A gamificação pela API: o registro do aluno rende XP e emblema depois do commit, reenviar não duplica, reabrir desconta, o
 * ranking é de todo elegível até sair (sem menor), a carga inicial é silenciosa e nada vaza entre consultorias. Só dados fictícios.
 */
@AutoConfigureMockMvc
class GamificacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    /** Estes testes são da regra permanente, com datas reais: a temporada fica fixa para valerem depois de 04/01/2027. */
    @MockitoSpyBean private RelogioDaGamificacao relogio;
    @Autowired private MotorDeGamificacao motor;
    @Autowired private GamificacaoAlunoRepository estados;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private TravaPorContrato trava;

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
    /** Treinar em 31/12 ou 01/01 rende também o emblema secreto "Virada" (15 XP): nesses dias há um emblema a mais. */
    private final int virada = hoje.getDayOfYear() == 1 || hoje.getDayOfYear() == hoje.lengthOfYear() ? 1 : 0;

    @BeforeEach
    void preparar() throws Exception {
        doReturn(Temporada.PRE).when(relogio).atual(any());
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        ana = api.criarAluno(admin, "Ana Fictícia Patente");
        beto = api.criarAluno(admin, "Beto Fictício Patente");
        loginAna = api.convidarEEntrar(admin, ana);
        loginBeto = api.convidarEEntrar(admin, beto);
        api.aceitarTermos(loginAna, loginBeto);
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
        assertThat(xp()).isEqualTo(60 + 15 * virada);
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
        assertThat(xp()).isEqualTo(60 + 15 * virada);
        assertThat(contar(avisos, ana)).isEqualTo(aposOPrimeiro);

        api.post("/aluno/gamificacao/novidades/vistas", loginAna, Map.of(), 204);
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("emblemas")).isEmpty();

        concluir(false, Instant.now().plusSeconds(5));
        assertThat(xp()).isEqualTo(30 + 15 * virada);
        assertThat(contar("select count(*) from conquista_aluno where aluno_id = ?", ana)).isEqualTo(2 + virada);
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
            jdbc.update("update gamificacao_aluno set fora_do_ranking = true where aluno_id = ?", ana);
            motor.reconciliar(ana, MotorDeGamificacao.Modo.REPARO);
            return null;
        }));

        Map<String, Object> linha = jdbc.queryForMap(
                "select fora_do_ranking, xp_total from gamificacao_aluno where aluno_id = ?", ana);
        assertThat(linha).containsEntry("fora_do_ranking", true).containsEntry("xp_total", 60L + 15 * virada);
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

        assertThat(contar("select count(*) from conquista_aluno where aluno_id = ? and visto_em is null", ana)).isEqualTo(3 + virada);
        assertThat(jdbc.queryForObject("select p.corpo from push_envio p join aluno a on a.usuario_id = p.usuario_id "
                + "where a.id = ? and p.tipo = 'EMBLEMAS'", String.class, ana)).isEqualTo("Você ganhou " + (3 + virada) + " emblemas.");
    }

    @Test
    void cargaInicialESilenciosa() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        jdbc.update("delete from conquista_aluno where aluno_id = ?", ana);
        jdbc.update("delete from xp_lancamento where aluno_id = ?", ana);
        jdbc.update("delete from gamificacao_aluno where aluno_id = ?", ana);

        assertThat(xp()).isEqualTo(60 + 15 * virada);
        JsonNode novidades = api.get("/aluno/gamificacao/novidades", loginAna, 200);
        assertThat(novidades.get("emblemas")).isEmpty();
        assertThat(novidades.get("conquistasAtualizadas").asBoolean()).isTrue();
    }

    private void adulta(UUID aluno) {
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(30), aluno);
    }

    private JsonNode ranking(JsonNode login) throws Exception {
        return api.get("/aluno/gamificacao/ranking", login, 200);
    }

    private void participar(JsonNode login, boolean participa) throws Exception {
        api.put("/aluno/gamificacao/ranking/participacao", login, Map.of("participa", participa), 204);
    }

    private JsonNode resumo(JsonNode login) throws Exception {
        return api.get("/aluno/gamificacao", login, 200);
    }

    private void avisoVisto(JsonNode login) throws Exception {
        api.post("/aluno/gamificacao/ranking/aviso/visto", login, null, 204);
    }

    /** XP direto no extrato, sem linha em {@code gamificacao_aluno}. */
    private void xpNoMes(UUID aluno, int pontos) {
        jdbc.update("insert into xp_lancamento (id, consultoria_id, aluno_id, chave, origem, pontos, data) "
                + "select ?, consultoria_id, id, ?, 'TREINO', ?, ? from aluno where id = ?", UUID.randomUUID(),
                "teste:" + UUID.randomUUID(), pontos, hoje, aluno);
    }

    private UUID usuario(UUID aluno) {
        return jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, aluno);
    }

    @Test
    void elegivelNasceNoRankingComAutorEEloESemMenor() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(15), beto);
        api.put("/aluno/gamificacao/ranking/participacao", loginBeto, Map.of("participa", true), 422);
        adulta(ana);

        JsonNode ranking = ranking(loginAna);
        assertThat(ranking.get("primeiros")).hasSize(1);
        assertThat(ranking.get("impedimentoDoRanking").isNull()).isTrue();
        JsonNode voce = ranking.get("voce");
        assertThat(voce.get("posicao").asInt()).isEqualTo(1);
        assertThat(voce.get("xp").asLong()).isEqualTo(60 + 15 * virada);
        assertThat(voce.get("autorId").asString()).isEqualTo(usuario(ana).toString());
        assertThat(voce.get("patente").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(voce.get("patente").get("divisao").asInt()).isEqualTo(3);
        // O elo é o atual, mesmo vendo um mês passado.
        LocalDate mesPassado = hoje.minusMonths(1);
        jdbc.update("insert into xp_lancamento (id, consultoria_id, aluno_id, chave, origem, pontos, data) "
                + "select ?, consultoria_id, id, 'teste:mes-passado', 'TREINO', 10, ? from aluno where id = ?", UUID.randomUUID(),
                mesPassado, ana);
        xpGravado(260);
        JsonNode antigo = api.get("/aluno/gamificacao/ranking?mes=" + java.time.YearMonth.from(mesPassado), loginAna, 200)
                .get("voce");
        assertThat(antigo.get("xp").asLong()).isEqualTo(10);
        assertThat(antigo.get("patente").get("codigo").asString()).isEqualTo("BRONZE");

        JsonNode doMenor = ranking(loginBeto);
        assertThat(doMenor.get("primeiros")).isEmpty();
        assertThat(doMenor.get("participa").asBoolean()).isFalse();
        assertThat(doMenor.get("impedimentoDoRanking").asString()).isEqualTo("MENOR");

        for (String mes : List.of("+999999999-01", "-999999999-01", "2026-13")) {
            assertThat(api.get("/aluno/gamificacao/ranking?mes=" + mes, loginAna, 422).toString()).contains("MES_INVALIDO");
        }
    }

    @Test
    void avisoUmaVezSoEQuemSaiuContinuaFora() throws Exception {
        adulta(ana);
        assertThat(resumo(loginAna).get("participaDoRanking").asBoolean()).isTrue();
        assertThat(resumo(loginAna).get("avisoDoRanking").asBoolean()).isTrue();
        // O treinador ler a ficha não dá o aviso por visto.
        api.get("/alunos/" + ana + "/gamificacao", admin, 200);
        assertThat(resumo(loginAna).get("avisoDoRanking").asBoolean()).isTrue();
        api.post("/aluno/gamificacao/ranking/aviso/visto", admin, null, 403);

        // Dois aparelhos: os dois 204 e o instante do primeiro fica.
        avisoVisto(loginAna);
        String quando = "select ranking_avisado_em::text from gamificacao_aluno where aluno_id = ?";
        String primeiro = jdbc.queryForObject(quando, String.class, ana);
        avisoVisto(loginAna);
        assertThat(jdbc.queryForObject(quando, String.class, ana)).isEqualTo(primeiro);
        assertThat(resumo(loginAna).get("avisoDoRanking").asBoolean()).isFalse();

        participar(loginAna, false);
        calcular();
        assertThat(resumo(loginAna).get("participaDoRanking").asBoolean()).isFalse();
        assertThat(ranking(loginAna).get("participa").asBoolean()).isFalse();
        assertThat(ranking(loginAna).get("primeiros")).isEmpty();
        participar(loginAna, true);
        assertThat(resumo(loginAna).get("participaDoRanking").asBoolean()).isTrue();
    }

    @Test
    void quemFicaElegivelDepoisEntraEVeOAvisoMasNaoComRankingDesligado() throws Exception {
        // Marcar como visto sem aviso pendente não gasta o aviso.
        avisoVisto(loginBeto);
        assertThat(resumo(loginBeto).get("impedimentoDoRanking").asString()).isEqualTo("SEM_DATA");
        assertThat(resumo(loginBeto).get("avisoDoRanking").asBoolean()).isFalse();
        assertThat(resumo(loginBeto).get("participaDoRanking").asBoolean()).isFalse();

        adulta(beto);
        jdbc.update("update aluno set perfil_reservado = true where id = ?", beto);
        assertThat(resumo(loginBeto).get("impedimentoDoRanking").asString()).isEqualTo("RESERVADO");
        jdbc.update("update aluno set perfil_reservado = null where id = ?", beto);
        assertThat(resumo(loginBeto).get("impedimentoDoRanking").isNull()).isTrue();
        assertThat(resumo(loginBeto).get("avisoDoRanking").asBoolean()).isTrue();

        for (Map<String, Object> desligado : List.<Map<String, Object>>of(
                Map.of("gamificacaoAtiva", true, "rankingAtivo", false),
                Map.of("gamificacaoAtiva", false, "rankingAtivo", true))) {
            api.put("/consultoria/gamificacao", admin, desligado, 200);
            assertThat(resumo(loginBeto).get("avisoDoRanking").asBoolean()).isFalse();
            assertThat(ranking(loginBeto).get("ativo").asBoolean()).isFalse();
            assertThat(ranking(loginBeto).get("primeiros")).isEmpty();
        }
    }

    @Test
    void semLinhaParticipaSemUsuarioNaoEOutraConsultoriaNaoAparece() throws Exception {
        adulta(ana);
        adulta(beto);
        UUID semAcesso = api.criarAluno(admin, "Caio Fictício Sem Acesso");
        adulta(semAcesso);
        JsonNode outra = api.novoTreinador();
        UUID alheio = api.criarAluno(outra, "Dora Fictícia Alheia");
        api.convidarEEntrar(outra, alheio);
        adulta(alheio);
        xpNoMes(beto, 40);
        xpNoMes(semAcesso, 90);
        xpNoMes(alheio, 90);
        assertThat(contar("select count(*) from gamificacao_aluno where aluno_id = ?", beto)).isZero();

        // Sem linha ele já participa e vê a própria posição; os colegas só o veem depois do aviso.
        assertThat(ranking(loginBeto).get("voce").get("posicao").asInt()).isEqualTo(1);
        assertThat(noRanking(loginAna)).isEmpty();

        JsonNode exportada = api.get("/alunos/" + beto + "/exportacao", admin, 200).get("gamificacao");
        assertThat(exportada.get("participaDoRanking").asBoolean()).isTrue();
        assertThat(exportada.path("rankingAvisadoEm").isNull()).isTrue();
        avisoVisto(loginBeto);
        assertThat(api.get("/alunos/" + beto + "/exportacao", admin, 200).get("gamificacao").get("rankingAvisadoEm").isNull())
                .isFalse();
        // Criar a linha recalcula o extrato e tira o XP avulso do teste.
        xpNoMes(beto, 40);
        assertThat(noRanking(loginAna)).containsExactly(usuario(beto).toString());
        // Sem XP no período não há linha própria.
        assertThat(ranking(loginAna).get("voce").isNull()).isTrue();
    }

    private JsonNode regrasDaEquipe() throws Exception {
        return api.get("/consultoria/gamificacao/regras", admin, 200);
    }

    private List<String> noRanking(JsonNode login) throws Exception {
        return ranking(login).get("primeiros").valueStream().map(p -> p.get("autorId").asString()).toList();
    }

    @Test
    void semAcessoSaiDoRankingEDaContagemDeParticipantes() throws Exception {
        adulta(ana);
        adulta(beto);
        // O XP avulso entra depois: o primeiro aviso cria a linha e recalcula o extrato.
        avisoVisto(loginAna);
        avisoVisto(loginBeto);
        xpNoMes(ana, 30);
        xpNoMes(beto, 40);
        JsonNode antes = regrasDaEquipe();
        assertThat(antes.get("ranking").get("participantes").asInt()).isEqualTo(2);
        assertThat(noRanking(loginAna)).containsExactly(usuario(beto).toString(), usuario(ana).toString());

        api.post("/alunos/" + beto + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        assertThat(noRanking(loginAna)).containsExactly(usuario(ana).toString());
        JsonNode depois = regrasDaEquipe();
        assertThat(depois.get("ranking").get("participantes").asInt()).isEqualTo(1);
        // A contagem por elo é de todos os ativos: não muda.
        assertThat(depois.get("patentes")).isEqualTo(antes.get("patentes"));

        api.post("/alunos/" + beto + "/acesso/reativar", admin, null, 200);
        assertThat(noRanking(loginAna)).hasSize(2);
        jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", beto);
        assertThat(noRanking(loginAna)).containsExactly(usuario(ana).toString());
        assertThat(regrasDaEquipe().get("ranking").get("participantes").asInt()).isEqualTo(1);
    }

    private void prazoDeAcesso(UUID aluno, LocalDate ate) {
        jdbc.update("update aluno set acesso_ate = ?, acesso_origem = 'LIBERACAO', acesso_definido_em = now() where id = ?", ate, aluno);
    }

    /** Contrato pendente direto no banco, com o prazo a {@code dias} de agora. */
    private void contratoPendente(UUID aluno, int dias) {
        jdbc.update("insert into contrato_aluno (id, consultoria_id, aluno_id, origem, titulo, texto, sha256, signatario, situacao, "
                        + "prazo_ate, pedido_id) select ?, consultoria_id, id, 'MODELO', 'Contrato fictício', 'Texto fictício.', ?, "
                        + "'ALUNO', 'PENDENTE', now() + make_interval(days => ?), ? from aluno where id = ?",
                UUID.randomUUID(), "a".repeat(64), dias, UUID.randomUUID(), aluno);
    }

    private JsonNode rankingNoPerfil(JsonNode quemOlha, UUID dono) throws Exception {
        return api.get("/aluno/comunidade/perfis/" + usuario(dono), quemOlha, 200).path("ranking");
    }

    private void foraDoRanking(UUID aluno) throws Exception {
        assertThat(noRanking(loginAna)).containsExactly(usuario(ana).toString());
        assertThat(regrasDaEquipe().get("ranking").get("participantes").asInt()).isEqualTo(1);
        // Regra de 28/12: quem está fora também não tem perfil para o colega.
        api.get("/aluno/comunidade/perfis/" + usuario(aluno), loginAna, 404);
        exportou(aluno, false, false);
    }

    @Test
    void contratoVencidoOuPeriodoEncerradoSaiDoRankingEDoPerfilEVoltaAoResolver() throws Exception {
        adulta(ana);
        adulta(beto);
        // O XP avulso entra depois: o primeiro aviso cria a linha e recalcula o extrato.
        avisoVisto(loginAna);
        avisoVisto(loginBeto);
        xpNoMes(ana, 30);
        xpNoMes(beto, 40);

        prazoDeAcesso(beto, hoje);
        contratoPendente(beto, 3);
        assertThat(noRanking(loginAna)).containsExactly(usuario(beto).toString(), usuario(ana).toString());
        assertThat(rankingNoPerfil(loginAna, beto).get("posicao").asInt()).isEqualTo(1);

        prazoDeAcesso(beto, hoje.minusDays(1));
        foraDoRanking(beto);
        prazoDeAcesso(beto, null);
        jdbc.update("update aluno set acesso_origem = null, acesso_definido_em = null where id = ?", beto);
        assertThat(noRanking(loginAna)).hasSize(2);

        contratoPendente(beto, -2);
        foraDoRanking(beto);
        contratoPendente(api.criarAluno(api.novoTreinador(), "Dora Fictícia Alheia"), -2);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, beto);
        assertThat(trava.comContratoPendenteVencido(consultoria)).containsExactly(beto);
        jdbc.update("update contrato_aluno set situacao = 'CANCELADO', cancelado_em = now(), motivo_cancelamento = 'Teste' where aluno_id = ?", beto);
        assertThat(noRanking(loginAna)).hasSize(2);
        exportou(beto, true, false);
    }

    @Test
    void quemNaoViuOAvisoNaoApareceAosColegasMasVeAPropriaPosicao() throws Exception {
        adulta(ana);
        adulta(beto);
        // Sair e voltar (Meu perfil, aba Ranking) não é ver o aviso.
        participar(loginBeto, false);
        participar(loginBeto, true);
        assertThat(resumo(loginBeto).get("avisoDoRanking").asBoolean()).isTrue();
        assertThat(contar("select count(*) from gamificacao_aluno where ranking_avisado_em is not null and aluno_id = ?", beto))
                .isZero();
        avisoVisto(loginAna);
        // Depois das linhas criadas (o recálculo tiraria o XP avulso).
        xpNoMes(ana, 30);
        xpNoMes(beto, 40);

        // Para Ana, Beto não existe: ela é a primeira, sem buraco na numeração.
        assertThat(noRanking(loginAna)).containsExactly(usuario(ana).toString());
        assertThat(ranking(loginAna).get("voce").get("posicao").asInt()).isEqualTo(1);
        // Beto se vê, na frente de quem já viu o aviso.
        assertThat(noRanking(loginBeto)).containsExactly(usuario(beto).toString(), usuario(ana).toString());
        assertThat(ranking(loginBeto).get("voce").get("posicao").asInt()).isEqualTo(1);
        assertThat(regrasDaEquipe().get("ranking").get("participantes").asInt()).isEqualTo(1);
        JsonNode noPerfil = rankingNoPerfil(loginAna, beto);
        assertThat(noPerfil.isMissingNode()).isTrue();
        assertThat(rankingNoPerfil(loginBeto, beto).get("posicao").asInt()).isEqualTo(1);

        // Aparecer não depende do aceite: só do aviso mostrado.
        jdbc.update("delete from aceite_termo where usuario_id = ?", usuario(beto));
        avisoVisto(loginBeto);
        assertThat(noRanking(loginAna)).containsExactly(usuario(beto).toString(), usuario(ana).toString());
        assertThat(regrasDaEquipe().get("ranking").get("participantes").asInt()).isEqualTo(2);
        assertThat(rankingNoPerfil(loginAna, beto).get("posicao").asInt()).isEqualTo(1);
    }

    private void exportou(UUID aluno, boolean participa, boolean saiu) throws Exception {
        JsonNode g = api.get("/alunos/" + aluno + "/exportacao", admin, 200).get("gamificacao");
        assertThat(g.get("participaDoRanking").asBoolean()).isEqualTo(participa);
        assertThat(g.get("saiuDoRanking").asBoolean()).isEqualTo(saiu);
    }

    @Test
    void exportacaoDizAParticipacaoPelaMesmaRegraDoResumoEASaidaAParte() throws Exception {
        exportou(beto, false, false); // sem data e sem linha
        jdbc.update("update aluno set data_nascimento = ? where id = ?", hoje.minusYears(15), beto);
        exportou(beto, false, false);
        adulta(beto);
        exportou(beto, true, false);
        jdbc.update("update aluno set perfil_reservado = true where id = ?", beto);
        exportou(beto, false, false);
        jdbc.update("update aluno set perfil_reservado = null where id = ?", beto);
        api.post("/alunos/" + beto + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        exportou(beto, false, false);

        participar(loginAna, false);
        exportou(ana, false, true);
        adulta(ana);
        exportou(ana, false, true);

        api.patch("/alunos/" + ana + "/situacao", admin, Map.of("ativo", false), 200);
        exportou(ana, false, true);
        String nome = jdbc.queryForObject("select nome from aluno where id = ?", String.class, ana);
        api.post("/alunos/" + ana + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        assertThat(api.get("/alunos/" + ana + "/exportacao", admin, 200).get("gamificacao").get("participaDoRanking").asBoolean())
                .isFalse();
    }

    /** Grava o emblema direto (o XP dele entra no próximo cálculo): o jeito de chegar a uma patente sem meses de treino. */
    private void ganhar(Emblema emblema) {
        jdbc.update("insert into conquista_aluno (id, consultoria_id, aluno_id, tipo, conquistada_em, visto_em) "
                + "select ?, consultoria_id, id, ?, now(), now() from aluno where id = ?", UUID.randomUUID(), emblema.name(), ana);
    }

    private void perder(Emblema emblema) {
        jdbc.update("delete from conquista_aluno where aluno_id = ? and tipo = ?", ana, emblema.name());
    }

    private void calcular() {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, ana);
        TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(s -> {
            motor.reconciliar(ana, MotorDeGamificacao.Modo.EVENTO);
            return null;
        }));
    }

    private void xpGravado(long xp) {
        jdbc.update("update gamificacao_aluno set xp_total = ? where aluno_id = ?", xp, ana);
    }

    private JsonNode patenteNova() throws Exception {
        return api.get("/aluno/gamificacao/novidades", loginAna, 200).get("patenteNova");
    }

    private JsonNode comemorada() throws Exception {
        return api.post("/aluno/gamificacao/patente/comemorada", loginAna, Map.of(), 200).get("patenteNova");
    }

    private boolean comemorar() throws Exception {
        return !comemorada().isNull();
    }

    private long vista() {
        return jdbc.queryForObject("select patente_vista_xp from gamificacao_aluno where aluno_id = ?", Long.class, ana);
    }

    /** Os textos do sino de conquistas, do aviso mais antigo ao mais novo. */
    private List<String> sino() {
        return jdbc.queryForList("select n.texto from notificacao n join aluno a on a.usuario_id = n.usuario_id "
                + "where a.id = ? and n.tipo = 'EMBLEMAS' order by n.criada_em", String.class, ana);
    }

    private static void patente(JsonNode posto, String codigo, int divisao) {
        assertThat(posto.get("codigo").asString()).isEqualTo(codigo);
        assertThat(posto.get("divisao").asInt()).isEqualTo(divisao);
    }

    @Test
    void comemoraDivisaoPatentePuloELendaENuncaRepeteQuandoCaiEVolta() throws Exception {
        assertThat(patenteNova().isNull()).isTrue();

        xpGravado(80);
        patente(patenteNova().get("de"), "FERRO", 3);
        patente(patenteNova().get("para"), "FERRO", 2);
        // Ver os emblemas não engole a comemoração da patente.
        api.post("/aluno/gamificacao/novidades/vistas", loginAna, Map.of(), 204);
        assertThat(patenteNova().isNull()).isFalse();
        assertThat(comemorar()).isTrue();
        assertThat(comemorar()).isFalse();
        assertThat(patenteNova().isNull()).isTrue();

        xpGravado(260);
        JsonNode nova = patenteNova();
        patente(nova.get("de"), "FERRO", 2);
        patente(nova.get("para"), "BRONZE", 3);
        patente(nova.get("seguinte"), "BRONZE", 2);
        assertThat(nova.get("xp").asLong()).isEqualTo(260);
        // O XP mudou entre as novidades e a reserva: volta a patente que foi marcada, não a que o app leu.
        xpGravado(420);
        nova = comemorada();
        patente(nova.get("de"), "FERRO", 2);
        patente(nova.get("para"), "BRONZE", 2);
        assertThat(nova.get("xp").asLong()).isEqualTo(420);
        assertThat(vista()).isEqualTo(410);

        // Pulou várias de uma vez: uma só, da primeira para a última; na Lenda não há seguinte.
        xpGravado(12000);
        nova = patenteNova();
        patente(nova.get("de"), "BRONZE", 2);
        assertThat(nova.get("para").get("codigo").asString()).isEqualTo("LENDA");
        assertThat(nova.get("para").get("divisao").isNull()).isTrue();
        assertThat(nova.get("seguinte").isNull()).isTrue();
        assertThat(comemorar()).isTrue();

        xpGravado(80);
        assertThat(patenteNova().isNull()).isTrue();
        assertThat(comemorar()).isFalse();
        assertThat(vista()).isEqualTo(12000);
        xpGravado(12000);
        assertThat(patenteNova().isNull()).isTrue();
        assertThat(comemorar()).isFalse();
        api.post("/aluno/gamificacao/patente/comemorada", admin, Map.of(), 403);
    }

    @Test
    void quemJaTinhaPatenteNaoComemoraOAntigoMasComemoraAProxima() throws Exception {
        api.get("/aluno/gamificacao", loginAna, 200);
        ganhar(Emblema.TREINOS_500);
        ganhar(Emblema.TREINOS_1000);
        calcular();
        // Linha de antes da coluna, já no Bronze III.
        jdbc.update("update gamificacao_aluno set patente_vista_xp = null where aluno_id = ?", ana);
        assertThat(patenteNova().isNull()).isTrue();
        calcular();
        assertThat(patenteNova().isNull()).isTrue();
        assertThat(vista()).isEqualTo(250);

        // A primeira coisa depois da V236 já é uma subida: comemora a partir do que ele tinha.
        jdbc.update("update gamificacao_aluno set patente_vista_xp = null where aluno_id = ?", ana);
        ganhar(Emblema.SEQUENCIA_52);
        calcular();
        patente(patenteNova().get("de"), "BRONZE", 3);
        patente(patenteNova().get("para"), "BRONZE", 2);
    }

    @Test
    void avisaSoPatenteNovaUmaVezSo() throws Exception {
        api.put("/aluno/push-token", loginAna,
                Map.of("token", "ExponentPushToken[" + UUID.randomUUID() + "]", "plataforma", "ANDROID"), 204);
        api.get("/aluno/gamificacao", loginAna, 200);
        ganhar(Emblema.SEQUENCIA_52);
        calcular();
        assertThat(sino()).isEmpty();

        ganhar(Emblema.TREINOS_1000);
        calcular();
        assertThat(sino()).containsExactly("Você chegou ao Bronze!");
        assertThat(jdbc.queryForObject("select p.corpo from push_envio p join aluno a on a.usuario_id = p.usuario_id "
                + "where a.id = ? and p.tipo = 'EMBLEMAS'", String.class, ana)).isEqualTo("Você chegou ao Bronze!");

        perder(Emblema.TREINOS_1000);
        calcular();
        ganhar(Emblema.TREINOS_1000);
        calcular();
        assertThat(sino()).containsExactly("Você chegou ao Bronze!");
    }

    @Test
    void patenteEEmblemaNoMesmoTreinoViramUmAvisoSo() throws Exception {
        api.get("/aluno/gamificacao", loginAna, 200);
        api.marcarSerie(loginAna, versao, treino, hoje);
        ganhar(Emblema.TREINOS_500);
        ganhar(Emblema.TREINOS_1000);
        concluir(true, Instant.now());
        assertThat(sino()).containsExactly("Você chegou ao Bronze!");
        assertThat(api.get("/aluno/gamificacao/novidades", loginAna, 200).get("emblemas")).isNotEmpty();
    }

    @Test
    void desligadaNaoAvisaNemGuardaComemoracaoParaDepois() throws Exception {
        api.get("/aluno/gamificacao", loginAna, 200);
        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", true), 200);
        ganhar(Emblema.TREINOS_500);
        ganhar(Emblema.TREINOS_1000);
        calcular();
        assertThat(patenteNova().isNull()).isTrue();
        assertThat(sino()).isEmpty();
        xpGravado(750);
        assertThat(comemorar()).isFalse();
        assertThat(vista()).isEqualTo(250);
        xpGravado(300);
        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", true, "rankingAtivo", true), 200);
        assertThat(patenteNova().isNull()).isTrue();
    }

    @Test
    void doisAparelhosAoMesmoTempoSoUmComemora() throws Exception {
        api.get("/aluno/gamificacao", loginAna, 200);
        xpGravado(750);
        Supplier<Boolean> chamada = () -> {
            try {
                return comemorar();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        };
        CompletableFuture<Boolean> um = CompletableFuture.supplyAsync(chamada);
        CompletableFuture<Boolean> outro = CompletableFuture.supplyAsync(chamada);
        assertThat(List.of(um.join(), outro.join())).containsExactlyInAnyOrder(true, false);
        assertThat(vista()).isEqualTo(750);
    }

    @Test
    void treinadorVeADoProprioAlunoEOutraConsultoriaRecebe404() throws Exception {
        api.marcarSerie(loginAna, versao, treino, hoje);
        concluir(true, Instant.now());
        JsonNode ficha = api.get("/alunos/" + ana + "/gamificacao", admin, 200);
        assertThat(ficha.get("resumo").get("patente").get("codigo").asString()).isEqualTo("FERRO");
        assertThat(ficha.get("emblemas")).hasSize(57);
        api.get("/alunos/" + ana + "/gamificacao", api.novoTreinador(), 404);

        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", true), 200);
        assertThat(api.get("/aluno/gamificacao", loginAna, 200).get("ativa").asBoolean()).isFalse();
        assertThat(api.get("/aluno/gamificacao/emblemas", loginAna, 200)).isEmpty();
    }
}
