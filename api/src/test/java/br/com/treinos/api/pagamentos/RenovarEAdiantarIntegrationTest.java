package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Adiantar mensalidade ({@code POST /contratacoes/{id}/adiantar}) e renovar a parcela única ({@code /renovar}), cada um com a
 * sua prévia: o que é criado, o que fica intacto, o toque repetido, as recusas, o isolamento e os centavos batendo entre
 * Visão geral, Movimentações e Cobranças. Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class RenovarEAdiantarIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeGeracaoDeCobrancas rotina;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private JsonNode plano(String periodicidade, long valor) throws Exception {
        return api.post("/financeiro/planos", admin, Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", valor,
                "periodicidade", periodicidade), 200);
    }

    private UUID aluno() throws Exception {
        return api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
    }

    private JsonNode contratar(UUID aluno, JsonNode plano, LocalDate inicio) throws Exception {
        return api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", inicio.toString(), "diaVencimento", inicio.getDayOfMonth()), 200);
    }

    private List<JsonNode> cobrancas(UUID aluno) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/alunos/" + aluno + "/cobrancas", admin, 200).forEach(lista::add);
        lista.sort((a, b) -> a.get("competencia").asString().compareTo(b.get("competencia").asString()));
        return lista;
    }

    private List<JsonNode> contratacoes(UUID aluno) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/alunos/" + aluno + "/contratacoes", admin, 200).forEach(lista::add);
        return lista;
    }

    private static String rota(JsonNode contratacao, String acao) {
        return "/contratacoes/" + contratacao.get("id").asString() + "/" + acao;
    }

    private static Map<String, Object> adiantamento(JsonNode contratacao, int quantidade) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("quantidade", quantidade);
        corpo.put("versao", contratacao.get("versao").asLong());
        return corpo;
    }

    /** O corpo de confirmação leva a primeira competência que a prévia mostrou. */
    private Map<String, Object> confirmacao(JsonNode contratacao, int quantidade) throws Exception {
        Map<String, Object> corpo = adiantamento(contratacao, quantidade);
        JsonNode previa = api.post(rota(contratacao, "adiantar") + "/previa", admin, corpo, 200);
        corpo.put("primeiraCompetencia", previa.get("novas").get(0).get("competencia").asString());
        return corpo;
    }

    private static Map<String, Object> renovacao(JsonNode contratacao, Long valorVisto) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("versao", contratacao.get("versao").asLong());
        if (valorVisto != null) {
            corpo.put("valorCentavos", valorVisto);
        }
        return corpo;
    }

    private static String codigo(JsonNode erro) {
        return erro.path("codigo").asString();
    }

    private int eventos(String acao, UUID aluno) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where acao = ? "
                + "and consultoria_id = (select consultoria_id from aluno where id = ?::uuid)", Integer.class, acao, aluno.toString());
        return n == null ? 0 : n;
    }

    private void rodarRotina(UUID aluno, LocalDate dia) {
        rotina.rodarNa(jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString()), dia);
    }

    private static LocalDate competencia(JsonNode c) {
        return LocalDate.parse(c.get("competencia").asString());
    }

    private void baixar(JsonNode cobranca) throws Exception {
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "PIX_DIRETO", "versao", cobranca.get("versao").asLong()), 200);
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int disparar(String caminho, Map<String, Object> corpo) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andReturn().getResponse().getStatus();
    }

    private List<Integer> doisToques(String caminho, Map<String, Object> corpo) throws Exception {
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> a = pool.submit(() -> { largada.await(); return disparar(caminho, corpo); });
            Future<Integer> b = pool.submit(() -> { largada.await(); return disparar(caminho, corpo); });
            largada.countDown();
            return List.of(a.get(), b.get());
        } finally {
            pool.shutdownNow();
        }
    }

    // ---- adiantar ----

    @Test
    void adiantarMostraAntesEDepoisCriaUmaVezERotinaNaoDuplica() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_001), hoje);
        List<JsonNode> antes = cobrancas(aluno);

        JsonNode previa = api.post(rota(contratacao, "adiantar") + "/previa", admin, adiantamento(contratacao, 2), 200);

        assertThat(cobrancas(aluno)).isEqualTo(antes);
        assertThat(eventos("MENSALIDADES_ADIANTADAS", aluno)).isZero();
        assertThat(previa.get("totalCentavos").asLong()).isEqualTo(20_002);
        assertThat(previa.get("abertasAntes").get("quantidade").asInt()).isEqualTo(1);
        assertThat(previa.get("abertasAntes").get("valorCentavos").asLong()).isEqualTo(10_001);
        assertThat(previa.get("abertasDepois").get("quantidade").asInt()).isEqualTo(3);
        assertThat(previa.get("abertasDepois").get("valorCentavos").asLong()).isEqualTo(30_003);
        assertThat(previa.get("jaEmAberto")).hasSize(1);
        assertThat(previa.get("novas")).hasSize(2);
        for (int n = 1; n <= 2; n++) {
            JsonNode nova = previa.get("novas").get(n - 1);
            assertThat(nova.get("cobrancaId").isNull()).isTrue();
            assertThat(competencia(nova)).isEqualTo(hoje.plusMonths(n));
            assertThat(nova.get("vencimento").asString())
                    .isEqualTo(CalendarioDeCobranca.vencimento(hoje.plusMonths(n), hoje.getDayOfMonth(), null).toString());
            assertThat(nova.get("valorCentavos").asLong()).isEqualTo(10_001);
        }

        Map<String, Object> corpo = confirmacao(contratacao, 2);
        JsonNode feito = api.post(rota(contratacao, "adiantar"), admin, corpo, 201);
        assertThat(feito.get("repetido").asBoolean()).isFalse();
        assertThat(feito.get("abertasDepois")).isEqualTo(previa.get("abertasDepois"));
        JsonNode repetido = api.post(rota(contratacao, "adiantar"), admin, corpo, 200);

        assertThat(repetido.get("repetido").asBoolean()).isTrue();
        assertThat(repetido.get("novas")).isEqualTo(feito.get("novas"));
        assertThat(cobrancas(aluno)).hasSize(3);
        assertThat(eventos("MENSALIDADES_ADIANTADAS", aluno)).isEqualTo(1);

        rodarRotina(aluno, hoje.plusMonths(2));
        assertThat(cobrancas(aluno)).hasSize(3);
        rodarRotina(aluno, hoje.plusMonths(3));
        assertThat(cobrancas(aluno)).extracting(RenovarEAdiantarIntegrationTest::competencia)
                .containsExactly(hoje, hoje.plusMonths(1), hoje.plusMonths(2), hoje.plusMonths(3));
    }

    @Test
    void doisToquesSimultaneosAdiantamUmaVezSo() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("TRIMESTRAL", 30_000), hoje);

        assertThat(doisToques(rota(contratacao, "adiantar"), confirmacao(contratacao, 2))).containsExactlyInAnyOrder(201, 200);

        assertThat(cobrancas(aluno)).extracting(RenovarEAdiantarIntegrationTest::competencia)
                .containsExactly(hoje, hoje.plusMonths(3), hoje.plusMonths(6));
    }

    @Test
    void previaVelhaDepoisDaRotinaNaoAdiantaNadaAMais() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000), hoje);
        Map<String, Object> corpo = confirmacao(contratacao, 2);
        rodarRotina(aluno, hoje.plusMonths(1));

        assertThat(codigo(api.post(rota(contratacao, "adiantar"), admin, corpo, 409))).isEqualTo("ADIANTAMENTO_MUDOU");

        assertThat(cobrancas(aluno)).hasSize(2);
    }

    @Test
    void mensalidadeCanceladaAMaoContinuaPerdoadaEAPagaNaoMuda() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000), hoje);
        baixar(cobrancas(aluno).get(0));
        JsonNode paga = cobrancas(aluno).get(0);
        Map<String, Object> primeiro = confirmacao(contratacao, 1);
        api.post(rota(contratacao, "adiantar"), admin, primeiro, 201);
        JsonNode adiantada = cobrancas(aluno).get(1);
        api.post("/cobrancas/" + adiantada.get("id").asString() + "/cancelar", admin,
                Map.of("motivo", "Motivo fictício", "versao", adiantada.get("versao").asLong()), 200);

        assertThat(codigo(api.post(rota(contratacao, "adiantar"), admin, primeiro, 409))).isEqualTo("ADIANTAMENTO_MUDOU");
        JsonNode seguinte = api.post(rota(contratacao, "adiantar"), admin, confirmacao(contratacao, 1), 201);

        assertThat(competencia(seguinte.get("novas").get(0))).isEqualTo(hoje.plusMonths(2));
        assertThat(cobrancas(aluno).get(0)).isEqualTo(paga);
    }

    @Test
    void adiantarRecusaOQueNaoGeraMensalidade() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000), hoje);
        String adiantar = rota(contratacao, "adiantar");
        api.post(adiantar + "/previa", admin, adiantamento(contratacao, 7), 400);
        api.post(adiantar + "/previa", admin, adiantamento(contratacao, 0), 400);
        api.post(adiantar, admin, adiantamento(contratacao, 1), 422);
        Map<String, Object> velha = adiantamento(contratacao, 1);
        velha.put("versao", 99);
        assertThat(codigo(api.post(adiantar + "/previa", admin, velha, 409))).isEqualTo("CONFLITO_EDICAO");

        JsonNode pausada = api.post(rota(contratacao, "pausar"), admin, Map.of("versao", contratacao.get("versao").asLong()), 200);
        assertThat(codigo(api.post(adiantar + "/previa", admin, adiantamento(pausada, 1), 409))).isEqualTo("CONTRATACAO_NAO_ATIVA");
        JsonNode encerrada = api.post(rota(contratacao, "encerrar"), admin, Map.of("versao", pausada.get("versao").asLong()), 200);
        assertThat(codigo(api.post(adiantar + "/previa", admin, adiantamento(encerrada, 1), 409))).isEqualTo("CONTRATACAO_ENCERRADA");

        JsonNode unica = contratar(aluno(), plano("PARCELA_UNICA", 10_000), hoje);
        assertThat(codigo(api.post(rota(unica, "adiantar") + "/previa", admin, adiantamento(unica, 1), 409)))
                .isEqualTo("CONTRATACAO_NAO_RECORRENTE");
        JsonNode fechado = fechado(aluno(), hoje);
        assertThat(codigo(api.post(rota(fechado, "adiantar") + "/previa", admin, adiantamento(fechado, 1), 409)))
                .isEqualTo("CONTRATO_FECHADO_NAO_ALTERA");
        assertThat(cobrancas(aluno)).hasSize(1);
    }

    private JsonNode fechado(UUID aluno, LocalDate inicio) throws Exception {
        return api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of(
                "planoComercialId", plano("MENSAL", 10_000).get("id").asString(), "inicio", inicio.toString(),
                "modoCobranca", "SALDO_ABERTO", "valorTotalCentavos", 50_000), 200);
    }

    @Test
    void depoisDaTrocaNoProximoCicloAsAdiantadasSeguemAGradeEOPrecoNovos() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000), hoje);
        JsonNode trocada = api.post(rota(contratacao, "trocar-plano"), admin, Map.of(
                "planoComercialId", plano("TRIMESTRAL", 30_000).get("id").asString(), "efeito", "PROXIMO_CICLO",
                "versao", contratacao.get("versao").asLong()), 200).get("contratacao");

        api.post(rota(trocada, "adiantar"), admin, confirmacao(trocada, 2), 201);

        LocalDate grade = hoje.plusMonths(1);
        assertThat(cobrancas(aluno)).extracting(RenovarEAdiantarIntegrationTest::competencia)
                .containsExactly(hoje, grade, grade.plusMonths(3), grade.plusMonths(6));
        assertThat(cobrancas(aluno)).extracting(c -> c.get("valorCentavos").asLong())
                .containsExactly(10_000L, 30_000L, 30_000L, 30_000L);
    }

    @Test
    void comDescontoEVencidaEmAbertoAsExistentesFicamIntactas() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusMonths(1).minusDays(5);
        JsonNode contratacao = api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of(
                "planoComercialId", plano("MENSAL", 10_000).get("id").asString(), "inicio", inicio.toString(),
                "diaVencimento", inicio.getDayOfMonth(), "gerarMesesAnteriores", true), 200);
        JsonNode ultima = cobrancas(aluno).getLast();
        api.post("/cobrancas/" + ultima.get("id").asString() + "/desconto", admin,
                Map.of("valorCentavos", 1_000, "motivo", "Motivo fictício", "versao", ultima.get("versao").asLong()), 200);
        List<JsonNode> antes = cobrancas(aluno);
        long emAberto = antes.stream().mapToLong(c -> c.get("valorCentavos").asLong()).sum();
        assertThat(antes.getFirst().get("vencida").asBoolean()).isTrue();

        JsonNode feito = api.post(rota(contratacao, "adiantar"), admin, confirmacao(contratacao, 1), 201);

        assertThat(feito.get("abertasAntes").get("quantidade").asInt()).isEqualTo(antes.size());
        assertThat(feito.get("abertasAntes").get("valorCentavos").asLong()).isEqualTo(emAberto);
        assertThat(feito.get("novas").get(0).get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(cobrancas(aluno).subList(0, antes.size())).isEqualTo(antes);
    }

    @Test
    void ancoraNoDia31NaoEncadeiaOMesCurto() throws Exception {
        YearMonth mes = YearMonth.from(hoje).minusMonths(1);
        while (mes.lengthOfMonth() < 31) {
            mes = mes.minusMonths(1);
        }
        LocalDate inicio = mes.atDay(31);
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000), inicio);

        api.post(rota(contratacao, "adiantar"), admin, confirmacao(contratacao, 4), 201);

        List<JsonNode> todas = cobrancas(aluno);
        long primeira = ChronoUnit.MONTHS.between(mes, YearMonth.from(competencia(todas.getFirst())));
        for (int n = 0; n < todas.size(); n++) {
            assertThat(competencia(todas.get(n))).isEqualTo(inicio.plusMonths(primeira + n));
        }
        assertThat(todas.size()).isGreaterThanOrEqualTo(5);
    }

    // ---- renovar ----

    @Test
    void renovarParcelaUnicaVencidaComecaHojeEDeixaAAbertaAntiga() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusMonths(1).minusDays(5);
        JsonNode contratacao = contratar(aluno, plano("PARCELA_UNICA", 70_001), inicio);
        List<JsonNode> antes = cobrancas(aluno);
        JsonNode renovacoes = api.get("/financeiro/visao-geral", admin, 200);
        assertThat(renovacoes.get("encerraramSemRenovar").get(0).get("renovavel").asBoolean()).isTrue();

        JsonNode previa = api.post(rota(contratacao, "renovar") + "/previa", admin, renovacao(contratacao, null), 200);

        assertThat(cobrancas(aluno)).isEqualTo(antes);
        assertThat(contratacoes(aluno)).hasSize(1);
        assertThat(eventos("CONTRATACAO_RENOVADA", aluno)).isZero();
        assertThat(previa.get("contratacao").isNull()).isTrue();
        assertThat(previa.get("antes").get("inicio").asString()).isEqualTo(inicio.toString());
        assertThat(previa.get("antes").get("terminoVigencia").asString()).isEqualTo(inicio.plusMonths(1).minusDays(1).toString());
        assertThat(previa.get("depois").get("inicio").asString()).isEqualTo(hoje.toString());
        assertThat(previa.get("depois").get("terminoVigencia").asString()).isEqualTo(hoje.plusMonths(1).minusDays(1).toString());
        assertThat(previa.get("depois").get("valorCentavos").asLong()).isEqualTo(70_001);
        assertThat(previa.get("cobranca").get("cobrancaId").isNull()).isTrue();
        assertThat(previa.get("cobranca").get("valorCentavos").asLong()).isEqualTo(70_001);
        // Vencia no dia do início: com o início deslocado para hoje, vence hoje e não no fim do ciclo.
        assertThat(previa.get("cobranca").get("vencimento").asString()).isEqualTo(hoje.toString());
        assertThat(previa.get("depois").get("diaVencimento").asInt()).isEqualTo(hoje.getDayOfMonth());
        assertThat(previa.get("abertasQueContinuam").get("quantidade").asInt()).isEqualTo(1);
        assertThat(previa.get("abertasQueContinuam").get("valorCentavos").asLong()).isEqualTo(70_001);

        JsonNode feita = api.post(rota(contratacao, "renovar"), admin, renovacao(contratacao, 70_001L), 200);

        assertThat(feita.get("depois")).isEqualTo(previa.get("depois"));
        assertThat(feita.get("contratacao").get("situacao").asString()).isEqualTo("ATIVA");
        assertThat(feita.get("contratacao").get("inicio").asString()).isEqualTo(hoje.toString());
        assertThat(contratacoes(aluno)).extracting(c -> c.get("situacao").asString()).containsExactlyInAnyOrder("ATIVA", "ENCERRADA");
        assertThat(cobrancas(aluno)).hasSize(2).contains(antes.get(0));
        assertThat(eventos("CONTRATACAO_RENOVADA", aluno)).isEqualTo(1);
        assertThat(eventos("CONTRATACAO_ENCERRADA", aluno)).isEqualTo(1);
        assertThat(api.get("/financeiro/visao-geral", admin, 200).get("encerraramSemRenovarCount").asInt()).isZero();

        // Repetir o toque na antiga e tocar de novo na nova (começa hoje) não cobram outro ciclo.
        assertThat(codigo(api.post(rota(contratacao, "renovar"), admin, renovacao(contratacao, 70_001L), 409)))
                .isEqualTo("CONTRATACAO_ENCERRADA");
        JsonNode nova = feita.get("contratacao");
        assertThat(codigo(api.post(rota(nova, "renovar"), admin, renovacao(nova, 70_001L), 409)))
                .isEqualTo("CICLO_ACABOU_DE_COMECAR");
        assertThat(cobrancas(aluno)).hasSize(2);
    }

    @Test
    void renovarAindaVigenteComecaNoDiaSeguinteAoTermino() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusDays(10);
        JsonNode contratacao = contratar(aluno, plano("PARCELA_UNICA", 70_000), inicio);

        JsonNode feita = api.post(rota(contratacao, "renovar"), admin, renovacao(contratacao, 70_000L), 200);

        assertThat(feita.get("depois").get("inicio").asString()).isEqualTo(inicio.plusMonths(1).toString());
        assertThat(competencia(feita.get("cobranca"))).isEqualTo(inicio.plusMonths(1));
        assertThat(cobrancas(aluno)).hasSize(2);
    }

    @Test
    void renovarUsaOPrecoAtualDoPlanoOuMantemOCombinado() throws Exception {
        UUID doPlano = aluno();
        UUID combinado = aluno();
        JsonNode plano = plano("PARCELA_UNICA", 70_000);
        JsonNode comPreco = contratar(doPlano, plano, hoje.minusDays(10));
        JsonNode comMotivo = api.post("/alunos/" + combinado + "/contratacoes", admin, Map.of(
                "planoComercialId", plano.get("id").asString(), "inicio", hoje.minusDays(10).toString(),
                "diaVencimento", 5, "valorCentavos", 60_000, "motivoValor", "Motivo fictício"), 200);
        api.put("/financeiro/planos/" + plano.get("id").asString(), admin, Map.of("nome", plano.get("nome").asString(),
                "valorCentavos", 80_000, "periodicidade", "PARCELA_UNICA", "versao", plano.get("versao").asLong()), 200);

        // A tela viu o valor antigo: nada é gravado.
        assertThat(codigo(api.post(rota(comPreco, "renovar"), admin, renovacao(comPreco, 70_000L), 409)))
                .isEqualTo("VALOR_DA_RENOVACAO_MUDOU");
        api.post(rota(comPreco, "renovar"), admin, renovacao(comPreco, null), 422);
        assertThat(contratacoes(doPlano)).hasSize(1);

        JsonNode nova = api.post(rota(comPreco, "renovar"), admin, renovacao(comPreco, 80_000L), 200);
        assertThat(nova.get("antes").get("valorCentavos").asLong()).isEqualTo(70_000);
        assertThat(nova.get("depois").get("valorCentavos").asLong()).isEqualTo(80_000);
        JsonNode mantida = api.post(rota(comMotivo, "renovar"), admin, renovacao(comMotivo, 60_000L), 200);
        assertThat(mantida.get("contratacao").get("valorCentavos").asLong()).isEqualTo(60_000);
        assertThat(mantida.get("contratacao").get("motivoValor").asString()).isEqualTo("Motivo fictício");
        assertThat(mantida.get("contratacao").get("diaVencimento").asInt()).isEqualTo(5);
    }

    @Test
    void doisToquesSimultaneosRenovamUmaVezSo() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("PARCELA_UNICA", 70_000), hoje.minusDays(10));

        assertThat(doisToques(rota(contratacao, "renovar"), renovacao(contratacao, 70_000L))).containsExactlyInAnyOrder(200, 409);

        assertThat(contratacoes(aluno)).hasSize(2);
        assertThat(cobrancas(aluno)).hasSize(2);
    }

    @Test
    void renovarRecusaRecorrenteFechadoPausadaArquivadoEQuemComecouHoje() throws Exception {
        JsonNode mensal = contratar(aluno(), plano("MENSAL", 10_000), hoje.minusDays(10));
        assertThat(codigo(api.post(rota(mensal, "renovar") + "/previa", admin, renovacao(mensal, null), 409)))
                .isEqualTo("CONTRATACAO_NAO_RENOVAVEL");
        JsonNode fechado = fechado(aluno(), hoje.minusDays(40));
        assertThat(codigo(api.post(rota(fechado, "renovar") + "/previa", admin, renovacao(fechado, null), 409)))
                .isEqualTo("CONTRATO_FECHADO_NAO_ALTERA");
        assertThat(api.get("/financeiro/visao-geral", admin, 200).get("encerraramSemRenovar").get(0).get("renovavel").asBoolean())
                .isFalse();

        JsonNode plano = plano("PARCELA_UNICA", 70_000);
        JsonNode deHoje = contratar(aluno(), plano, hoje);
        assertThat(codigo(api.post(rota(deHoje, "renovar") + "/previa", admin, renovacao(deHoje, null), 409)))
                .isEqualTo("CICLO_ACABOU_DE_COMECAR");

        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano, hoje.minusDays(10));
        JsonNode pausada = api.post(rota(contratacao, "pausar"), admin, Map.of("versao", contratacao.get("versao").asLong()), 200);
        assertThat(codigo(api.post(rota(pausada, "renovar") + "/previa", admin, renovacao(pausada, null), 409)))
                .isEqualTo("CONTRATACAO_NAO_ATIVA");
        JsonNode retomada = api.post(rota(contratacao, "retomar"), admin, Map.of("versao", pausada.get("versao").asLong()), 200);
        api.post("/financeiro/planos/" + plano.get("id").asString() + "/arquivar", admin,
                Map.of("versao", plano.get("versao").asLong()), 200);
        assertThat(codigo(api.post(rota(retomada, "renovar"), admin, renovacao(retomada, 70_000L), 409)))
                .isEqualTo("PLANO_COMERCIAL_ARQUIVADO");
        // A recusa no meio da renovação desfaz o encerramento.
        assertThat(contratacoes(aluno)).extracting(c -> c.get("situacao").asString()).containsExactly("ATIVA");
    }

    @Test
    void quemPagouAParcelaUnicaRenovaUmaVez() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("PARCELA_UNICA", 70_000), hoje.minusDays(10));
        baixar(cobrancas(aluno).get(0));
        JsonNode encerrada = contratacoes(aluno).get(0);
        assertThat(encerrada.get("situacao").asString()).isEqualTo("ENCERRADA");

        JsonNode feita = api.post(rota(encerrada, "renovar"), admin, renovacao(encerrada, 70_000L), 200);

        assertThat(feita.get("depois").get("inicio").asString()).isEqualTo(hoje.minusDays(10).plusMonths(1).toString());
        assertThat(contratacoes(aluno)).hasSize(2);
        assertThat(cobrancas(aluno)).hasSize(2);
        // Nada é encerrado aqui: a baixa já tinha encerrado.
        assertThat(eventos("CONTRATACAO_ENCERRADA", aluno)).isZero();
        // Já não é a última do aluno: não renova de novo a partir dela.
        assertThat(codigo(api.post(rota(encerrada, "renovar"), admin, renovacao(encerrada, 70_000L), 409)))
                .isEqualTo("CONTRATACAO_ENCERRADA");
        assertThat(contratacao.get("id")).isEqualTo(encerrada.get("id"));
    }

    @Test
    void planoQuePassouASerRecorrenteNaoSeRenova() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("PARCELA_UNICA", 70_000);
        JsonNode contratacao = contratar(aluno, plano, hoje.minusDays(10));
        api.put("/financeiro/planos/" + plano.get("id").asString(), admin, Map.of("nome", plano.get("nome").asString(),
                "valorCentavos", 70_000, "periodicidade", "MENSAL", "versao", plano.get("versao").asLong()), 200);

        assertThat(codigo(api.post(rota(contratacao, "renovar"), admin, renovacao(contratacao, 70_000L), 409)))
                .isEqualTo("PLANO_NAO_E_MAIS_PARCELA_UNICA");
        assertThat(contratacoes(aluno)).extracting(c -> c.get("situacao").asString()).containsExactly("ATIVA");
        assertThat(cobrancas(aluno)).hasSize(1);
    }

    // ---- quem pode ----

    @Test
    void outraConsultoriaOuAlunoDeOutroResponsavelDa404ESemPermissaoDa403() throws Exception {
        UUID aluno = aluno();
        JsonNode mensal = contratar(aluno, plano("MENSAL", 10_000), hoje);
        UUID outroAluno = aluno();
        JsonNode unica = contratar(outroAluno, plano("PARCELA_UNICA", 10_000), hoje.minusDays(10));
        JsonNode estranho = api.novoTreinador();
        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode soOsProprios = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR"), true);

        Map<String, Object> adiantar = confirmacao(mensal, 1);
        Map<String, Object> renovar = renovacao(unica, 10_000L);
        Map<String, Map<String, Object>> rotas = Map.of(
                rota(mensal, "adiantar"), adiantar, rota(mensal, "adiantar") + "/previa", adiantar,
                rota(unica, "renovar"), renovar, rota(unica, "renovar") + "/previa", renovar);
        for (var r : rotas.entrySet()) {
            api.post(r.getKey(), estranho, r.getValue(), 404);
            api.post(r.getKey(), soOsProprios, r.getValue(), 404);
            api.post(r.getKey(), leitor, r.getValue(), 403);
        }
        assertThat(cobrancas(aluno)).hasSize(1);
        assertThat(cobrancas(outroAluno)).hasSize(1);
    }

    // ---- centavos ----

    @Test
    void adiantadasPagasBatemEmVisaoGeralMovimentacoesECobrancas() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_001), hoje);
        api.post(rota(contratacao, "adiantar"), admin, confirmacao(contratacao, 2), 201);
        baixar(cobrancas(aluno).get(0));
        baixar(cobrancas(aluno).get(2));

        long recebido = api.get("/financeiro/painel", admin, 200).get("cartoes").get("recebidoCentavos").asLong();

        assertThat(recebido).isEqualTo(20_002);
        assertThat(api.get("/financeiro/extrato?de=" + hoje.withDayOfMonth(1) + "&ate=" + hoje, admin, 200)
                .get("entrouCentavos").asLong()).isEqualTo(recebido);
        assertThat(api.get("/financeiro/cobrancas?situacao=PAGA&pagoDe=" + hoje.withDayOfMonth(1) + "&pagoAte=" + hoje, admin, 200)
                .get("totais").get("pagoCentavos").asLong()).isEqualTo(recebido);
        JsonNode todas = api.get("/financeiro/cobrancas", admin, 200).get("totais");
        assertThat(todas.get("totalCentavos").asLong()).isEqualTo(30_003);
        assertThat(todas.get("emAbertoCentavos").asLong()).isEqualTo(10_001);
    }
}
