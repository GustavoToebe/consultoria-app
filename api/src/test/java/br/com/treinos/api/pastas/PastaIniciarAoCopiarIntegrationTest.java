package br.com.treinos.api.pastas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.planos.liberacao.RotinaDeLiberacaoDePlanos;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Iniciar a pasta nova" ({@code POST /pastas/{id}/replicar} com {@code iniciar}): copia, publica (ou agenda) e finaliza a
 * origem numa transação só. Dados fictícios.
 */
@AutoConfigureMockMvc
class PastaIniciarAoCopiarIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;
    @Autowired
    private RotinaDeLiberacaoDePlanos rotina;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluno;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno Fictício");
    }

    @Test
    void semIniciarACopiaContinuaEmRascunhoEOsOutrosCamposSaoIgnorados() throws Exception {
        String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("100"));
        Map<String, Object> corpo = corpo(hoje, false);
        corpo.put("iniciar", false);
        corpo.put("avisarAluno", true);
        corpo.put("confirmarAvisos", true);

        JsonNode nova = replicar(origem, corpo, 200);

        assertThat(nova.get("liberarEm").isNull()).isTrue();
        assertThat(versoes(nova, "plano_treino", "versao_publicada")).containsExactly(0);
        assertThat(versoes(nova, "plano_dieta", "versao_publicada")).containsExactly(0);
    }

    @Test
    void inicioHojeOuPassadoPublicaNaHoraEVoltaComOAlunoNaPastaNova() throws Exception {
        for (LocalDate inicio : List.of(hoje, hoje.minusDays(3))) {
            String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("100"));

            JsonNode nova = replicar(origem, corpo(inicio, true), 200);

            assertThat(nova.get("liberarEm").isNull()).as("%s", inicio).isTrue();
            assertThat(versoes(nova, "plano_treino", "versao_liberada")).containsExactly(1);
            assertThat(versoes(nova, "plano_dieta", "versao_liberada")).containsExactly(1);
            assertThat(concluidaEm(origem)).isNotNull();
            assertThat(api.get("/alunos/" + aluno + "/pastas/vigente", treinador, 200).at("/pasta/id").asString())
                    .isEqualTo(nova.get("id").asString());
        }
    }

    @Test
    void inicioFuturoAgendaParaODiaESemFinalizarAOrigemFicaAberta() throws Exception {
        // A origem precisa estar em uso (treino publicado) para ser a pasta vigente.
        String origem = pasta("Plano 1");
        publicado("planos-treino", origem, ApiDeTeste.treino().conteudo());
        criarPlano("planos-dieta", origem, dieta("100"));
        Map<String, Object> corpo = corpo(hoje.plusDays(7), true);
        corpo.put("finalizarOrigem", false);

        JsonNode nova = replicar(origem, corpo, 200);

        assertThat(nova.get("liberarEm").asString()).isEqualTo(hoje.plusDays(7).toString());
        assertThat(versoes(nova, "plano_treino", "versao_publicada")).containsExactly(1);
        assertThat(versoes(nova, "plano_treino", "versao_liberada")).containsExactly(0);
        assertThat(versoes(nova, "plano_dieta", "versao_liberada")).containsExactly(0);
        assertThat(concluidaEm(origem)).isNull();
        assertThat(api.get("/alunos/" + aluno + "/pastas/vigente", treinador, 200).at("/pasta/id").asString())
                .isEqualTo(origem);
    }

    @Test
    void avisaOAlunoSoQuandoNaoForDesmarcado() throws Exception {
        api.convidarEEntrar(treinador, aluno);
        String origem = pasta("Plano 1");
        publicado("planos-treino", origem, ApiDeTeste.treino().conteudo());
        banco.update("delete from aviso_plano_liberado where aluno_id = ?", aluno);

        Map<String, Object> calado = corpo(hoje, true);
        calado.put("avisarAluno", false);
        replicar(origem, calado, 200);
        assertThat(avisos()).isZero();

        // A origem já saiu finalizada: como o app, as cópias seguintes omitem finalizarOrigem.
        Map<String, Object> avisando = corpo(hoje, true);
        avisando.remove("finalizarOrigem");
        replicar(origem, avisando, 200);
        assertThat(avisos()).isEqualTo(1);

        Map<String, Object> agendadaCalada = corpo(hoje.plusDays(7), true);
        agendadaCalada.remove("finalizarOrigem");
        agendadaCalada.put("avisarAluno", false);
        JsonNode agendada = replicar(origem, agendadaCalada, 200);
        assertThat(banco.queryForObject("select avisar_na_liberacao from plano_treino where pasta_id = ?::uuid",
                Boolean.class, agendada.get("id").asString())).isFalse();
    }

    @Test
    void planoComErroNaoCriaNadaENaoFinalizaAOrigem() throws Exception {
        String origem = pasta("Plano 1");
        criarPlano("planos-treino", origem, ApiDeTeste.treino().conteudo());
        criarPlano("planos-dieta", origem, null); // sem refeição: erro
        api.convidarEEntrar(treinador, aluno);

        JsonNode erro = replicar(origem, corpo(hoje, true), 422);

        assertThat(erro.path("codigo").asString()).isEqualTo("PLANO_INVALIDO");
        assertThat(erro.path("fieldErrors").valueStream().map(f -> f.path("field").asString()))
                .isNotEmpty().allMatch(f -> f.startsWith("dieta"));
        nadaMudou(origem);
        assertThat(avisos()).isZero();
    }

    @Test
    void avisosPedemConfirmacaoENadaECriadoAteLa() throws Exception {
        String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("0")); // 0 kcal no dia: aviso
        Map<String, Object> corpo = corpo(hoje, true);

        JsonNode aviso = replicar(origem, corpo, 422);

        assertThat(aviso.path("codigo").asString()).isEqualTo("CONFIRMAR_AVISOS");
        nadaMudou(origem);

        corpo.put("confirmarAvisos", true);
        JsonNode nova = replicar(origem, corpo, 200);
        assertThat(versoes(nova, "plano_dieta", "versao_liberada")).containsExactly(1);
    }

    @Test
    void doisPlanosDoMesmoTipoNaoIniciam() throws Exception {
        String origem = pasta("Plano 1");
        criarPlano("planos-treino", origem, ApiDeTeste.treino().conteudo());
        criarPlano("planos-treino", origem, ApiDeTeste.treino().conteudo());

        JsonNode erro = replicar(origem, corpo(hoje, true), 409);

        assertThat(erro.path("codigo").asString()).isEqualTo("PLANOS_PENDENTES_DUPLICADOS");
        assertThat(erro.path("fieldErrors").valueStream().map(f -> f.path("field").asString())).containsOnly("treino");
        nadaMudou(origem);
    }

    @Test
    void pastaSemPlanoNaoInicia() throws Exception {
        String origem = pasta("Plano 1");

        assertThat(replicar(origem, corpo(hoje, true), 409).path("codigo").asString()).isEqualTo("PASTA_SEM_PLANOS");

        nadaMudou(origem);
    }

    @Test
    void semPermissaoDePublicarADietaNaoIniciaMasCopiaOComoRascunho() throws Exception {
        String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("100"));
        String soTreino = pasta("Só treino");
        criarPlano("planos-treino", soTreino, ApiDeTeste.treino().conteudo());
        comPermissoes("ALUNO_LER", "PASTA_ALTERAR", "TREINO_LER", "DIETA_LER", "TREINO_ALTERAR", "DIETA_ALTERAR",
                "TREINO_PUBLICAR");

        replicar(origem, corpo(hoje, true), 403);
        nadaMudou(origem);

        // Tipo que a pasta não tem não pede permissão; sem iniciar, nada muda em relação a hoje.
        replicar(soTreino, corpo(hoje, true), 200);
        replicar(origem, corpo(hoje, false), 200);
    }

    @Test
    void outraConsultoriaNaoIniciaNemDescobreAPasta() throws Exception {
        String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("100"));

        api.post("/pastas/" + origem + "/replicar", api.novoTreinador(), corpo(hoje, true), 404);

        nadaMudou(origem);
    }

    @Test
    void origemSoAgendadaPerdeOAgendamentoENaoDesligaAPastaNova() throws Exception {
        String origem = pasta("Plano 1");
        JsonNode plano = criarPlano("planos-treino", origem, ApiDeTeste.treino().conteudo());
        api.post("/planos-treino/" + plano.at("/plano/id").asString() + "/publicar", treinador, Map.of("versao",
                plano.at("/plano/versao").asLong(), "confirmarAvisos", true, "liberarEm", hoje.plusDays(3).toString()), 200);

        JsonNode nova = replicar(origem, corpo(hoje, true), 200);
        rotina.rodarNa(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                treinador.path("usuario").path("id").asString()), hoje.plusDays(3));

        assertThat(banco.queryForList("select pasta_id::text from plano_treino where aluno_id = ? and ativo", String.class, aluno))
                .containsExactly(nova.get("id").asString());
        assertThat(banco.queryForObject("select count(*) from plano_treino where pasta_id = ?::uuid and liberar_em is not null",
                Integer.class, origem)).isZero();
    }

    @Test
    void reenvioComAOrigemJaFinalizadaNaoCriaOutraPasta() throws Exception {
        String origem = pastaComPlanos(ApiDeTeste.treino().conteudo(), dieta("100"));
        replicar(origem, corpo(hoje, true), 200);

        assertThat(replicar(origem, corpo(hoje, true), 409).path("codigo").asString()).isEqualTo("PASTA_JA_FINALIZADA");

        assertThat(banco.queryForObject("select count(*) from pasta_plano where aluno_id = ? and titulo = 'Plano novo'",
                Integer.class, aluno)).isEqualTo(1);
    }

    @Test
    void comOrigemFinalizadaENovaAgendadaOAlunoSegueRegistrandoNaAtual() throws Exception {
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String origem = pasta("Plano 1");
        publicado("planos-treino", origem, treino.conteudo());
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        String versao = api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString();

        replicar(origem, corpo(hoje.plusDays(7), true), 200);
        // A trava aceita o próprio dia da conclusão: recua para o registro de hoje ser "depois" dela.
        banco.update("update pasta_plano set concluida_em = now() - interval '3 days' where id = ?::uuid", origem);

        assertThat(api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString()).isEqualTo(versao);
        Map<String, Object> serie = new LinkedHashMap<>();
        serie.put("id", UUID.randomUUID().toString());
        serie.put("planoVersaoId", versao);
        serie.put("sessaoUid", treino.sessaoUid().toString());
        serie.put("exercicioUid", treino.exercicioUid().toString());
        serie.put("serieUid", treino.wsUid().toString());
        serie.put("data", hoje.toString());
        serie.put("carga", "30");
        serie.put("repeticoes", 5);
        serie.put("concluida", true);
        serie.put("alteradoNoAparelhoEm", Instant.now().toString());
        JsonNode lote = api.post("/aluno/execucoes/lote", login, Map.of("registros", List.of(serie)), 200);
        assertThat(lote.at("/resultados/0/situacao").asString()).isEqualTo("ACEITO");
    }

    // ---- montagem ----

    private Map<String, Object> corpo(LocalDate inicio, boolean iniciar) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("titulo", "Plano novo");
        corpo.put("inicio", inicio.toString());
        corpo.put("fim", inicio.plusDays(14).toString());
        corpo.put("finalizarOrigem", true);
        if (iniciar) corpo.put("iniciar", true);
        return corpo;
    }

    private JsonNode replicar(String pasta, Map<String, Object> corpo, int esperado) throws Exception {
        return api.post("/pastas/" + pasta + "/replicar", treinador, corpo, esperado);
    }

    private String pasta(String titulo) throws Exception {
        return api.post("/alunos/" + aluno + "/pastas", treinador, Map.of("titulo", titulo,
                "inicio", hoje.minusDays(20).toString(), "fim", hoje.plusDays(5).toString()), 200).get("id").asString();
    }

    private String pastaComPlanos(Object treino, Object dieta) throws Exception {
        String pasta = pasta("Plano 1");
        criarPlano("planos-treino", pasta, treino);
        criarPlano("planos-dieta", pasta, dieta);
        return pasta;
    }

    /** Plano em rascunho na pasta; {@code conteudo} nulo fica com o rascunho vazio. Devolve o plano como ficou. */
    private JsonNode criarPlano(String tipo, String pasta, Object conteudo) throws Exception {
        JsonNode plano = api.post("/alunos/" + aluno + "/" + tipo, treinador, Map.of("titulo", "Plano", "pastaId", pasta), 200);
        if (conteudo == null) return plano;
        return api.put("/" + tipo + "/" + plano.at("/plano/id").asString() + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", conteudo, plano.at("/plano/versao").asLong()), 200);
    }

    private void publicado(String tipo, String pasta, Object conteudo) throws Exception {
        JsonNode plano = criarPlano(tipo, pasta, conteudo);
        api.post("/" + tipo + "/" + plano.at("/plano/id").asString() + "/publicar", treinador,
                Map.of("versao", plano.at("/plano/versao").asLong(), "confirmarAvisos", true), 200);
    }

    private static ConteudoDieta dieta(String kcal) {
        return new ConteudoDieta(null, null, null, List.of(new ConteudoDieta.Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "A", List.of(new ConteudoDieta.Item(UUID.randomUUID(), null,
                        "Item manual", new BigDecimal("100"), "g", new BigDecimal(kcal), BigDecimal.ONE, BigDecimal.TEN,
                        BigDecimal.ZERO, true)))))), List.of(), null, List.of());
    }

    private List<Integer> versoes(JsonNode pasta, String tabela, String coluna) {
        return banco.queryForList("select " + coluna + " from " + tabela + " where pasta_id = ?::uuid", Integer.class,
                pasta.get("id").asString());
    }

    private Object concluidaEm(String pasta) {
        return banco.queryForObject("select concluida_em from pasta_plano where id = ?::uuid", Object.class, pasta);
    }

    private int avisos() {
        return banco.queryForObject("select count(*) from aviso_plano_liberado where aluno_id = ?", Integer.class, aluno);
    }

    /** Recusado: a origem segue aberta, sem pasta nova, sem publicação e sem as linhas de auditoria do replicar. */
    private void nadaMudou(String origem) {
        assertThat(concluidaEm(origem)).isNull();
        assertThat(banco.queryForList("select titulo from pasta_plano where aluno_id = ?", String.class, aluno))
                .doesNotContain("Plano novo");
        assertThat(banco.queryForObject("select count(*) from plano_treino where aluno_id = ? and versao_publicada > 0",
                Integer.class, aluno)).isZero();
        assertThat(banco.queryForObject("select count(*) from auditoria where acao in ('PASTA_REPLICADA', "
                + "'PASTA_FINALIZADA', 'PLANO_PUBLICADO', 'TREINO_PUBLICADO') and consultoria_id = "
                + "(select consultoria_id from usuario where id = ?::uuid)", Integer.class,
                treinador.path("usuario").path("id").asString())).isZero();
    }

    private void comPermissoes(String... codigos) {
        String usuario = treinador.path("usuario").path("id").asString();
        banco.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Assistente'", usuario);
        banco.update("delete from perfil_permissao where perfil_id = (select perfil_id from usuario where id = ?::uuid)", usuario);
        for (String codigo : codigos) {
            banco.update("insert into perfil_permissao(perfil_id, codigo) select perfil_id, ? from usuario where id = ?::uuid",
                    codigo, usuario);
        }
    }
}
