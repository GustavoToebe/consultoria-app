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
import java.util.Collections;
import java.util.ArrayList;
import java.util.Comparator;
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
 * Item 24 parte 4: reajuste em lote de um plano e repasse por membro. Centavos batendo entre Visão geral, Movimentações,
 * Cobranças e o repasse; toque repetido e simultâneo; o que nunca muda; isolamento. Dados fictícios.
 */
@AutoConfigureMockMvc
class ReajusteERepasseIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private static String id(JsonNode n) {
        return n.get("id").asString();
    }

    private static String codigo(JsonNode erro) {
        return erro.path("codigo").asString();
    }

    private Map<String, Object> corpoDoPlano(String nome, long valor, String periodicidade) {
        return new LinkedHashMap<>(Map.of("nome", nome, "valorCentavos", valor, "periodicidade", periodicidade));
    }

    private JsonNode plano(long valor) throws Exception {
        return api.post("/financeiro/planos", admin, corpoDoPlano("Plano " + UUID.randomUUID(), valor, "MENSAL"), 200);
    }

    private JsonNode mudarPreco(JsonNode plano, long valor, String periodicidade) throws Exception {
        Map<String, Object> corpo = corpoDoPlano(plano.get("nome").asString(), valor, periodicidade);
        corpo.put("versao", plano.get("versao").asLong());
        return api.put("/financeiro/planos/" + id(plano), admin, corpo, 200);
    }

    private UUID aluno() throws Exception {
        return api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
    }

    private JsonNode contratar(UUID aluno, JsonNode plano, Map<String, Object> mais) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("planoComercialId", id(plano), "inicio", hoje.toString(),
                "diaVencimento", hoje.getDayOfMonth()));
        corpo.putAll(mais);
        return api.post("/alunos/" + aluno + "/contratacoes", admin, corpo, 200);
    }

    private JsonNode contratar(UUID aluno, JsonNode plano) throws Exception {
        return contratar(aluno, plano, Map.of());
    }

    private JsonNode contratacao(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/contratacoes", admin, 200).get(0);
    }

    private List<JsonNode> cobrancas(UUID aluno) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/alunos/" + aluno + "/cobrancas", admin, 200).forEach(lista::add);
        lista.sort(Comparator.comparing((JsonNode c) -> c.get("vencimento").asString())
                .thenComparing(c -> c.get("tipo").asString()));
        return lista;
    }

    private List<Long> valores(UUID aluno) throws Exception {
        return cobrancas(aluno).stream().map(c -> c.get("valorCentavos").asLong()).toList();
    }

    private void adiantar(UUID aluno, int quantidade) throws Exception {
        JsonNode c = contratacao(aluno);
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("quantidade", quantidade, "versao", c.get("versao").asLong()));
        JsonNode previa = api.post("/contratacoes/" + id(c) + "/adiantar/previa", admin, corpo, 200);
        corpo.put("primeiraCompetencia", previa.get("novas").get(0).get("competencia").asString());
        api.post("/contratacoes/" + id(c) + "/adiantar", admin, corpo, 201);
    }

    private JsonNode baixar(JsonNode cobranca) throws Exception {
        return api.post("/cobrancas/" + id(cobranca) + "/baixa-manual", admin, Map.of("data", hoje.toString(), "forma",
                "DINHEIRO", "versao", cobranca.get("versao").asLong()), 200);
    }

    private void acao(JsonNode cobranca, String acao) throws Exception {
        api.post("/cobrancas/" + id(cobranca) + "/" + acao, admin,
                Map.of("motivo", "Motivo fictício", "versao", cobranca.get("versao").asLong()), 200);
    }

    private static String rota(JsonNode plano) {
        return "/financeiro/planos/" + id(plano) + "/reajustar";
    }

    private JsonNode previa(JsonNode plano) throws Exception {
        return api.post(rota(plano) + "/previa", admin, Map.of(), 200);
    }

    /** O que a tela manda: o valor visto e, com a versão, cada contratação e cobrança que vai mudar. */
    private static Map<String, Object> confirmacao(JsonNode previa) {
        List<Map<String, Object>> contratacoes = new ArrayList<>();
        List<Map<String, Object>> cobrancas = new ArrayList<>();
        for (JsonNode c : previa.get("contratacoes")) {
            contratacoes.add(Map.of("id", c.get("contratacaoId").asString(), "versao", c.get("versao").asLong()));
            for (JsonNode m : c.get("cobrancas")) {
                if (m.path("mantida").isNull() || m.path("mantida").isMissingNode()) {
                    cobrancas.add(Map.of("id", m.get("cobrancaId").asString(), "versao", m.get("versao").asLong()));
                }
            }
        }
        return Map.of("valorCentavos", previa.get("valorNovoCentavos").asLong(), "contratacoes", contratacoes,
                "cobrancas", cobrancas);
    }

    private static Map<String, String> motivos(JsonNode resposta) {
        Map<String, String> motivos = new LinkedHashMap<>();
        resposta.get("fora").forEach(f -> motivos.put(f.get("contratacaoId").asString(), f.get("motivo").asString()));
        return motivos;
    }

    private int eventos(String acao) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where acao = ? "
                + "and consultoria_id = (select consultoria_id from usuario where id = ?::uuid)", Integer.class, acao,
                admin.get("usuario").get("id").asString());
        return n == null ? 0 : n;
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = id(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200));
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String idDoUsuario(JsonNode sessao) {
        return sessao.get("usuario").get("id").asString();
    }

    /** Os três lugares que têm de concordar: lista de Cobranças, Visão geral e Movimentações. */
    private void conferirTotais(long recebido, long emAberto) throws Exception {
        JsonNode totais = api.get("/financeiro/cobrancas", admin, 200).get("totais");
        assertThat(totais.get("pagoCentavos").asLong()).as("cobranças pagas").isEqualTo(recebido);
        assertThat(totais.get("emAbertoCentavos").asLong()).as("cobranças em aberto").isEqualTo(emAberto);
        assertThat(api.get("/financeiro/painel", admin, 200).get("cartoes").get("recebidoCentavos").asLong())
                .as("visão geral").isEqualTo(recebido);
        assertThat(api.get("/financeiro/extrato", admin, 200).get("entrouCentavos").asLong()).as("movimentações")
                .isEqualTo(recebido);
    }

    private int disparar(String caminho, Map<String, Object> corpo) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andReturn().getResponse().getStatus();
    }

    // ---- reajuste ----

    @Test
    void reajusteMudaSoAsProximasDeQuemPagaOPrecoDoPlanoERepetirNaoFazNada() throws Exception {
        JsonNode plano = plano(10_001);
        UUID padrao = aluno();
        contratar(padrao, plano, Map.of("inicio", hoje.minusMonths(1).toString(), "gerarMesesAnteriores", true));
        adiantar(padrao, 2);
        // [vencida, vence hoje, futura, futura paga]
        baixar(cobrancas(padrao).get(3));
        UUID combinado = aluno();
        JsonNode doCombinado = contratar(combinado, plano, Map.of("valorCentavos", 9_000, "motivoValor", "Motivo fictício"));
        UUID pausado = aluno();
        JsonNode doPausado = contratar(pausado, plano);
        api.post("/contratacoes/" + id(doPausado) + "/pausar", admin, Map.of("versao", doPausado.get("versao").asLong()), 200);
        plano = mudarPreco(plano, 12_345, "MENSAL");
        conferirTotais(10_001, 10_001 * 3 + 9_000 + 10_001);

        JsonNode previa = previa(plano);
        assertThat(previa.get("valorNovoCentavos").asLong()).isEqualTo(12_345);
        assertThat(previa.get("contratacoes").size()).isEqualTo(1);
        assertThat(previa.get("contratacoes").get(0).get("valorAntesCentavos").asLong()).isEqualTo(10_001);
        assertThat(previa.get("contratacoes").get(0).get("cobrancas").size()).isEqualTo(2);
        assertThat(previa.get("totalAntesCentavos").asLong()).isEqualTo(10_001);
        assertThat(previa.get("totalDepoisCentavos").asLong()).isEqualTo(12_345);
        assertThat(motivos(previa)).containsEntry(id(doCombinado), "VALOR_COMBINADO")
                .containsEntry(id(doPausado), "PAUSADA").hasSize(2);
        assertThat(valores(padrao)).containsExactly(10_001L, 10_001L, 10_001L, 10_001L);
        assertThat(eventos("PLANO_COMERCIAL_REAJUSTE_APLICADO")).isZero();

        Map<String, Object> corpo = confirmacao(previa);
        JsonNode feito = api.post(rota(plano), admin, corpo, 200);
        assertThat(feito.get("repetido").asBoolean()).isFalse();
        assertThat(valores(padrao)).containsExactly(10_001L, 12_345L, 12_345L, 10_001L);
        assertThat(valores(combinado)).containsExactly(9_000L);
        assertThat(valores(pausado)).containsExactly(10_001L);
        conferirTotais(10_001, 10_001 + 12_345 * 2 + 9_000 + 10_001);

        JsonNode denovo = api.post(rota(plano), admin, corpo, 200);
        assertThat(denovo.get("repetido").asBoolean()).isTrue();
        assertThat(denovo.get("contratacoes").size()).isZero();
        assertThat(eventos("PLANO_COMERCIAL_REAJUSTE_APLICADO")).isEqualTo(1);

        adiantar(padrao, 1);
        assertThat(valores(padrao).getLast()).isEqualTo(12_345L);
    }

    @Test
    void comDescontoParteOuOutroPrecoNaoMudaOVencimentoEmpurradoFicaEOLinkSai() throws Exception {
        JsonNode plano = plano(10_000);
        UUID aluno = aluno();
        contratar(aluno, plano);
        adiantar(aluno, 3);
        List<JsonNode> todas = cobrancas(aluno);
        api.post("/cobrancas/" + id(todas.get(0)) + "/desconto", admin,
                Map.of("valorCentavos", 1_000, "motivo", "Motivo fictício", "versao", todas.get(0).get("versao").asLong()), 200);
        api.post("/cobrancas/" + id(todas.get(1)) + "/pagamento-parcial", admin, Map.of("pedidoId",
                UUID.randomUUID().toString(), "versao", todas.get(1).get("versao").asLong(), "valorCentavos", 3_333, "data",
                hoje.toString(), "forma", "DINHEIRO"), 201);
        jdbc.update("update cobranca_aluno set valor_centavos = 7777 where id = ?::uuid", id(todas.get(2)));
        LocalDate original = LocalDate.parse(todas.get(3).get("vencimento").asString());
        jdbc.update("update cobranca_aluno set vencimento = ?::date, vencimento_original = ?::date, "
                        + "link_url = 'https://pagamento.invalid/x', link_slug = 'x', link_valor_centavos = 10000, "
                        + "link_gerado_em = now() where id = ?::uuid", original.plusDays(3).toString(), original.toString(),
                id(todas.get(3)));
        plano = mudarPreco(plano, 11_000, "MENSAL");

        JsonNode previa = previa(plano);
        Map<String, String> mantidas = new LinkedHashMap<>();
        previa.get("contratacoes").get(0).get("cobrancas").forEach(m -> mantidas.put(m.get("cobrancaId").asString(),
                m.path("mantida").isNull() ? "MUDA" : m.path("mantida").asString()));
        assertThat(mantidas).containsEntry(id(todas.get(0)), "COM_DESCONTO").containsEntry(id(todas.get(1)), "PAGA_EM_PARTE")
                .containsEntry(id(todas.get(2)), "OUTRO_VALOR").containsEntry(id(todas.get(3)), "MUDA");

        api.post(rota(plano), admin, confirmacao(previa), 200);
        Map<String, Object> linha = jdbc.queryForMap("select valor_centavos, vencimento::text as vencimento, "
                + "vencimento_original::text as original, link_url from cobranca_aluno where id = ?::uuid", id(todas.get(3)));
        assertThat(linha).containsEntry("valor_centavos", 11_000L).containsEntry("vencimento", original.plusDays(3).toString())
                .containsEntry("original", original.toString()).containsEntry("link_url", null);
        assertThat(jdbc.queryForList("select valor_centavos from cobranca_aluno where id in (?::uuid, ?::uuid, ?::uuid) "
                + "order by valor_centavos", Long.class, id(todas.get(0)), id(todas.get(1)), id(todas.get(2))))
                .containsExactly(6_667L, 7_777L, 9_000L);
    }

    @Test
    void previaVelhaPrecoMudadoEPlanoQueNaoSeReajustaSaoRecusados() throws Exception {
        JsonNode plano = plano(10_000);
        UUID aluno = aluno();
        contratar(aluno, plano);
        plano = mudarPreco(plano, 11_000, "MENSAL");
        Map<String, Object> vista = confirmacao(previa(plano));
        assertThat(codigo(api.post(rota(plano), admin, Map.of(), 409))).isEqualTo("REAJUSTE_MUDOU");

        baixar(cobrancas(aluno).get(0));
        assertThat(codigo(api.post(rota(plano), admin, vista, 409))).isEqualTo("REAJUSTE_MUDOU");
        Map<String, Object> outraVista = confirmacao(previa(plano));
        plano = mudarPreco(plano, 12_000, "MENSAL");
        assertThat(codigo(api.post(rota(plano), admin, outraVista, 409))).isEqualTo("REAJUSTE_MUDOU");
        assertThat(valores(aluno)).containsExactly(10_000L);

        JsonNode trimestral = mudarPreco(plano, 30_000, "TRIMESTRAL");
        assertThat(motivos(previa(trimestral))).containsValue("PERIODICIDADE_DIFERENTE").hasSize(1);
        JsonNode unica = mudarPreco(trimestral, 30_000, "PARCELA_UNICA");
        assertThat(codigo(api.post(rota(unica) + "/previa", admin, Map.of(), 409))).isEqualTo("PLANO_NAO_RECORRENTE");
        JsonNode mensal = mudarPreco(unica, 11_000, "MENSAL");
        JsonNode arquivado = api.post("/financeiro/planos/" + id(mensal) + "/arquivar", admin,
                Map.of("versao", mensal.get("versao").asLong()), 200);
        assertThat(codigo(api.post(rota(arquivado) + "/previa", admin, Map.of(), 409)))
                .isEqualTo("PLANO_COMERCIAL_ARQUIVADO");
    }

    @Test
    void descontoPendenteMaiorQueOValorNovoFicaDeFora() throws Exception {
        JsonNode plano = plano(10_000);
        UUID aluno = aluno();
        JsonNode c = contratar(aluno, plano);
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("quantidade", 3, "valorCentavos", 6_000, "versao",
                c.get("versao").asLong()));
        JsonNode previa = api.post("/contratacoes/" + id(c) + "/desconto/previa", admin, corpo, 200);
        List<Map<String, Object>> vistas = new ArrayList<>();
        previa.get("cobrancas").forEach(i -> {
            if (!i.path("cobrancaId").isNull() && i.path("mantida").isNull()) {
                vistas.add(Map.of("cobrancaId", i.get("cobrancaId").asString(), "versao", i.get("versao").asLong()));
            }
        });
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("vistas", vistas);
        api.post("/contratacoes/" + id(c) + "/desconto", admin, corpo, 201);
        plano = mudarPreco(plano, 5_000, "MENSAL");

        assertThat(motivos(previa(plano))).containsEntry(id(c), "DESCONTO_MAIOR");
    }

    @Test
    void doisToquesAoMesmoTempoAplicamUmaVez() throws Exception {
        JsonNode plano = plano(10_000);
        List<UUID> alunos = List.of(aluno(), aluno(), aluno());
        for (UUID a : alunos) {
            contratar(a, plano);
        }
        plano = mudarPreco(plano, 10_999, "MENSAL");
        Map<String, Object> corpo = confirmacao(previa(plano));
        String caminho = rota(plano);
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> a = pool.submit(() -> { largada.await(); return disparar(caminho, corpo); });
            Future<Integer> b = pool.submit(() -> { largada.await(); return disparar(caminho, corpo); });
            largada.countDown();
            assertThat(List.of(a.get(), b.get())).containsExactly(200, 200);
        } finally {
            pool.shutdownNow();
        }
        for (UUID a : alunos) {
            assertThat(valores(a)).containsExactly(10_999L);
        }
        assertThat(eventos("PLANO_COMERCIAL_REAJUSTE_APLICADO")).isEqualTo(1);
    }

    @Test
    void reajusteRespeitaConsultoriaPermissaoEATravaDosProprios() throws Exception {
        JsonNode plano = plano(10_000);
        JsonNode estranho = api.novoTreinador();
        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode soOsProprios = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR"), true);
        for (String caminho : List.of(rota(plano), rota(plano) + "/previa")) {
            api.post(caminho, estranho, Map.of(), 404);
            api.post(caminho, leitor, Map.of(), 403);
            api.post(caminho, soOsProprios, Map.of(), 403);
        }
    }

    // ---- repasse ----

    private UUID alunoDe(JsonNode responsavel) throws Exception {
        UUID aluno = aluno();
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?::uuid",
                responsavel == null ? null : idDoUsuario(responsavel), aluno.toString());
        return aluno;
    }

    private JsonNode avulsa(UUID aluno, long valor) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(), "alunoIds",
                List.of(aluno.toString()), "descricao", "Cobrança fictícia", "valorCentavos", valor, "parcelas", 1,
                "primeiroVencimento", hoje.toString()), 201);
        return cobrancas(aluno).stream().filter(c -> c.get("valorCentavos").asLong() == valor
                && "ABERTA".equals(c.get("situacao").asString())).findFirst().orElseThrow();
    }

    private static JsonNode linha(JsonNode repasse, String usuarioId) {
        for (JsonNode l : repasse.get("linhas")) {
            if (usuarioId == null ? l.get("usuarioId").isNull() : usuarioId.equals(l.get("usuarioId").asString())) {
                return l;
            }
        }
        throw new AssertionError("Linha fora do repasse.");
    }

    private void porcentagem(JsonNode quem, String percentual) throws Exception {
        api.put("/financeiro/repasse/" + idDoUsuario(quem), admin, Map.of("percentual", percentual), 204);
    }

    @Test
    void repasseFechaCentavoACentavoComVisaoGeralMovimentacoesECobrancas() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode bia = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode plano = plano(10_001);

        UUID deAna = alunoDe(ana);
        contratar(deAna, plano);
        JsonNode mensalidade = cobrancas(deAna).get(0);
        api.post("/cobrancas/" + id(mensalidade) + "/pagamento-parcial", admin, Map.of("pedidoId",
                UUID.randomUUID().toString(), "versao", mensalidade.get("versao").asLong(), "valorCentavos", 3_334, "data",
                hoje.toString(), "forma", "DINHEIRO"), 201);
        baixar(avulsa(deAna, 101));
        UUID deBia = alunoDe(bia);
        JsonNode comTaxa = baixar(avulsa(deBia, 3_333));
        jdbc.update("update cobranca_aluno set valor_liquido_centavos = 3000 where id = ?::uuid", id(comTaxa));
        UUID semDono = alunoDe(null);
        baixar(avulsa(semDono, 7));
        acao(baixar(avulsa(semDono, 555)), "estornar");
        acao(baixar(avulsa(semDono, 444)), "contestar");
        avulsa(semDono, 999);
        long recebido = 3_334 + 101 + 3_333 + 7;

        conferirTotais(recebido, 6_667 + 999);
        JsonNode porPagamento = api.get("/financeiro/cobrancas?pagoDe=" + hoje.withDayOfMonth(1) + "&pagoAte=" + hoje, admin,
                200).get("totais");
        assertThat(porPagamento.get("pagoCentavos").asLong()).isEqualTo(recebido);

        JsonNode sem = api.get("/financeiro/repasse", admin, 200);
        assertThat(sem.get("recebidoCentavos").asLong()).isEqualTo(recebido);
        assertThat(sem.get("repasseCentavos").asLong()).isZero();
        assertThat(linha(sem, idDoUsuario(ana)).get("repasseCentavos").isNull()).isTrue();

        JsonNode antes = api.post("/financeiro/repasse/" + idDoUsuario(bia) + "/previa", admin, Map.of("percentual", "50"),
                200);
        assertThat(antes.get("repasseCentavos").asLong()).isEqualTo(1_667);
        assertThat(linha(api.get("/financeiro/repasse", admin, 200), idDoUsuario(bia)).get("percentual").isNull()).isTrue();

        porcentagem(ana, "33.33");
        porcentagem(bia, "50");
        porcentagem(bia, "50");
        assertThat(eventos("REPASSE_PERCENTUAL_ALTERADO")).isEqualTo(2);

        JsonNode repasse = api.get("/financeiro/repasse?mes=" + YearMonth.from(hoje), admin, 200);
        assertThat(linha(repasse, idDoUsuario(ana)).get("recebidoCentavos").asLong()).isEqualTo(3_435);
        // 3435 x 33,33% = 1144,8855
        assertThat(linha(repasse, idDoUsuario(ana)).get("repasseCentavos").asLong()).isEqualTo(1_145);
        // 3333 x 50% = 1666,5, para cima
        assertThat(linha(repasse, idDoUsuario(bia)).get("repasseCentavos").asLong()).isEqualTo(1_667);
        assertThat(linha(repasse, null).get("recebidoCentavos").asLong()).isEqualTo(7);
        assertThat(linha(repasse, null).get("repasseCentavos").isNull()).isTrue();
        long soma = 0;
        long somaDoRepasse = 0;
        for (JsonNode l : repasse.get("linhas")) {
            soma += l.get("recebidoCentavos").asLong();
            somaDoRepasse += l.get("repasseCentavos").asLong(0);
        }
        assertThat(soma).isEqualTo(recebido);
        assertThat(repasse.get("repasseCentavos").asLong()).isEqualTo(somaDoRepasse).isEqualTo(1_145 + 1_667);

        JsonNode antigo = api.get("/financeiro/repasse?mes=" + YearMonth.from(hoje).minusMonths(1), admin, 200);
        assertThat(antigo.get("recebidoCentavos").asLong()).isZero();
        assertThat(antigo.get("repasseCentavos").asLong()).isZero();
        api.get("/financeiro/repasse?mes=" + YearMonth.from(hoje).plusMonths(1), admin, 400);
    }

    @Test
    void repasseRespeitaConsultoriaPermissaoELimites() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode estranho = api.novoTreinador();
        JsonNode soOsProprios = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR", "EQUIPE_LER"), true);
        JsonNode semEquipe = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR"), false);
        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "EQUIPE_LER"), false);
        String caminho = "/financeiro/repasse/" + idDoUsuario(ana);

        api.put(caminho, estranho, Map.of("percentual", "10"), 404);
        api.post(caminho + "/previa", estranho, Map.of("percentual", "10"), 404);
        assertThat(api.get("/financeiro/repasse", estranho, 200).get("linhas").toString()).doesNotContain(idDoUsuario(ana));
        api.get("/financeiro/repasse", soOsProprios, 403);
        api.get("/financeiro/repasse", semEquipe, 403);
        api.put(caminho, leitor, Map.of("percentual", "10"), 403);
        api.get("/financeiro/repasse", leitor, 200);
        for (String ruim : List.of("-1", "100.01", "1.005")) {
            assertThat(codigo(api.put(caminho, admin, Map.of("percentual", ruim), 422))).isEqualTo("REPASSE_INVALIDO");
        }
        porcentagem(ana, "100");
        // Sem o campo (ou com o nome errado) nada é apagado: só {"percentual":null} tira a porcentagem.
        api.put(caminho, admin, new LinkedHashMap<>(), 422);
        api.put(caminho, admin, Map.of("percentua", "10"), 422);
        // Quem altera o financeiro e vê a equipe, sem ser Administrador, não define a própria porcentagem nem a de outro.
        JsonNode financeiro = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR", "EQUIPE_LER"), false);
        for (String alvo : List.of(caminho, "/financeiro/repasse/" + idDoUsuario(financeiro))) {
            api.put(alvo, financeiro, Map.of("percentual", "100"), 403);
            api.post(alvo + "/previa", financeiro, Map.of("percentual", "100"), 403);
        }
        api.put(caminho, admin, Collections.singletonMap("percentual", null), 204);
        assertThat(linha(api.get("/financeiro/repasse", admin, 200), idDoUsuario(ana)).get("percentual").isNull()).isTrue();
    }

    // ---- meses fechados ----

    private final YearMonth passado = YearMonth.from(hoje).minusMonths(1);

    private JsonNode pagarEm(UUID aluno, long valor, LocalDate data) throws Exception {
        JsonNode c = avulsa(aluno, valor);
        return api.post("/cobrancas/" + id(c) + "/baixa-manual", admin, Map.of("data", data.toString(), "forma",
                "DINHEIRO", "versao", c.get("versao").asLong()), 200);
    }

    private JsonNode repasseDe(YearMonth mes) throws Exception {
        return api.get("/financeiro/repasse?mes=" + mes, admin, 200);
    }

    /** "recebido/percentual/repasse" da linha, com "-" no que a API manda nulo. */
    private String resumo(YearMonth mes, JsonNode quem) throws Exception {
        JsonNode l = linha(repasseDe(mes), quem == null ? null : idDoUsuario(quem));
        JsonNode p = l.get("percentual");
        return l.get("recebidoCentavos").asLong() + "/" + (p.isNull() ? "-" : p.decimalValue().stripTrailingZeros()
                .toPlainString()) + "/" + (l.get("repasseCentavos").isNull() ? "-" : l.get("repasseCentavos").asLong());
    }

    /** Porcentagem que já valia antes de qualquer troca (o estado no dia da migration). */
    private void porcentagemDeSempre(JsonNode quem, int percentual) {
        jdbc.update("update usuario set repasse_percentual = ? where id = ?::uuid", percentual, idDoUsuario(quem));
    }

    private int guardados(String coluna, Object id) {
        Integer n = jdbc.queryForObject("select count(*) from repasse_anterior where " + coluna + " = ?::uuid",
                Integer.class, id.toString());
        return n == null ? 0 : n;
    }

    private void editarResponsavel(UUID aluno, JsonNode quem) throws Exception {
        long versao = api.get("/alunos/" + aluno, admin, 200).get("versao").asLong();
        api.put("/alunos/" + aluno, admin, Map.of("nome", "Aluno Fictício " + aluno, "responsavelId", idDoUsuario(quem), "versao",
                versao), 200);
    }

    private void trocarEmLote(UUID aluno, JsonNode quem) throws Exception {
        api.post("/alunos/lote/responsavel", admin, Map.of("alunoIds", List.of(aluno), "responsavelId", idDoUsuario(quem)), 200);
    }

    @Test
    void trocarResponsavelOuPorcentagemNaoMudaMesFechado() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode bia = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        porcentagemDeSempre(ana, 10);
        porcentagemDeSempre(bia, 50);
        UUID editado = alunoDe(ana);
        UUID emLote = alunoDe(ana);
        UUID semDono = alunoDe(null);
        LocalDate antes = passado.atDay(1);
        JsonNode estornada = pagarEm(editado, 1_000, antes);
        pagarEm(emLote, 2_000, antes);
        pagarEm(semDono, 400, antes);
        pagarEm(editado, 100, hoje);
        pagarEm(emLote, 200, hoje);
        pagarEm(semDono, 40, hoje);

        editarResponsavel(editado, bia);
        trocarEmLote(emLote, bia);
        trocarEmLote(semDono, bia);
        porcentagem(ana, "90");
        porcentagem(bia, "20");
        // Segunda troca no mesmo mês: o que vale para o mês fechado continua sendo o de antes da primeira.
        porcentagem(bia, "30");
        editarResponsavel(editado, ana);
        editarResponsavel(editado, bia);

        assertThat(resumo(passado, ana)).isEqualTo("3000/10/300");
        assertThat(resumo(passado, bia)).isEqualTo("0/50/0");
        assertThat(resumo(passado, null)).isEqualTo("400/-/-");
        assertThat(resumo(YearMonth.from(hoje), bia)).isEqualTo("340/30/102");
        assertThat(resumo(YearMonth.from(hoje), ana)).isEqualTo("0/90/0");
        // A prévia de um mês fechado não promete o que salvar não faz.
        assertThat(api.post("/financeiro/repasse/" + idDoUsuario(ana) + "/previa?mes=" + passado, admin,
                Map.of("percentual", "99"), 200).get("repasseCentavos").asLong()).isEqualTo(300);

        // Pagamento lançado depois, com data do mês fechado, e estorno: caem no dono e na porcentagem daquele mês.
        pagarEm(editado, 500, antes);
        assertThat(resumo(passado, ana)).isEqualTo("3500/10/350");
        acao(estornada, "estornar");
        assertThat(resumo(passado, ana)).isEqualTo("2500/10/250");
        assertThat(resumo(passado, bia)).isEqualTo("0/50/0");
    }

    @Test
    void cadaMesLeOValorQueValiaNeleECriarAlunoNaoGuardaNada() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode bia = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode estranho = api.novoTreinador();
        porcentagemDeSempre(ana, 10);
        String criado = api.post("/alunos", admin, Map.of("nome", "Aluno Fictício criado", "responsavelId",
                idDoUsuario(ana)), 200).get("id").asString();
        assertThat(guardados("aluno_id", criado)).isZero();
        UUID aluno = UUID.fromString(criado);
        pagarEm(aluno, 1_000, passado.atDay(1));
        pagarEm(aluno, 2_000, passado.minusMonths(2).atDay(1));
        // Histórico de trocas antigas: até três meses atrás o aluno era da Bia, e a Ana recebia 5% até então.
        String consultoria = jdbc.queryForObject("select consultoria_id::text from usuario where id = ?::uuid", String.class,
                idDoUsuario(ana));
        jdbc.update("insert into repasse_anterior (consultoria_id, ate_mes, aluno_id, responsavel_id) "
                + "values (?::uuid, ?::date, ?::uuid, ?::uuid)", consultoria, passado.minusMonths(2).atDay(1).toString(),
                aluno.toString(), idDoUsuario(bia));
        jdbc.update("insert into repasse_anterior (consultoria_id, ate_mes, membro_id, percentual) "
                + "values (?::uuid, ?::date, ?::uuid, 5)", consultoria, passado.minusMonths(2).atDay(1).toString(),
                idDoUsuario(ana));

        assertThat(resumo(passado.minusMonths(2), bia)).isEqualTo("2000/-/-");
        assertThat(resumo(passado.minusMonths(2), ana)).isEqualTo("0/5/0");
        assertThat(resumo(passado, ana)).isEqualTo("1000/10/100");
        assertThat(repasseDe(passado.minusMonths(2)).get("recebidoCentavos").asLong()).isEqualTo(2_000);
        assertThat(api.get("/financeiro/repasse?mes=" + passado, estranho, 200).toString()).doesNotContain(idDoUsuario(ana));

        // Quem não pode mudar não deixa registro, nem a outra consultoria.
        JsonNode financeiro = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR", "EQUIPE_LER"),
                false);
        api.put("/financeiro/repasse/" + idDoUsuario(bia), financeiro, Map.of("percentual", "100"), 403);
        api.put("/financeiro/repasse/" + idDoUsuario(bia), estranho, Map.of("percentual", "100"), 404);
        api.post("/alunos/lote/responsavel", estranho, Map.of("alunoIds", List.of(aluno), "responsavelId",
                estranho.get("usuario").get("id").asString()), 404);
        assertThat(guardados("membro_id", idDoUsuario(bia))).isZero();
        assertThat(guardados("aluno_id", aluno)).isEqualTo(1);

        // Apagar um aluno (desfazer da importação) leva o histórico dele junto.
        UUID apagado = aluno();
        trocarEmLote(apagado, bia);
        assertThat(guardados("aluno_id", apagado)).isEqualTo(1);
        jdbc.update("delete from aluno where id = ?::uuid", apagado.toString());
        assertThat(guardados("aluno_id", apagado)).isZero();
    }

    // ---- a partir de qual mês (só na primeira definição) ----

    private static String repasseDoMembro(JsonNode quem) {
        return "/financeiro/repasse/" + idDoUsuario(quem);
    }

    private static Map<String, Object> desde(String percentual, YearMonth mes) {
        return Map.of("percentual", percentual, "aPartirDe", mes.toString());
    }

    /** "mês/recebido/repasse" de cada mês que a prévia oferece, com "-" no que vem nulo. */
    private List<String> meses(JsonNode quem, String percentual) throws Exception {
        List<String> lidos = new ArrayList<>();
        api.post(repasseDoMembro(quem) + "/previa", admin, Map.of("percentual", percentual), 200).get("meses").forEach(m ->
                lidos.add(m.get("mes").asString() + "/" + m.get("recebidoCentavos").asLong() + "/"
                        + (m.get("repasseCentavos").isNull() ? "-" : m.get("repasseCentavos").asLong())));
        return lidos;
    }

    @Test
    void primeiraPorcentagemValeDoMesEscolhidoEMudarDepoisNaoAlteraMesFechado() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode bia = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        YearMonth este = YearMonth.from(hoje);
        YearMonth tres = este.minusMonths(3);
        YearMonth dois = este.minusMonths(2);
        UUID aluno = alunoDe(ana);
        pagarEm(aluno, 1_000, tres.atDay(1));
        pagarEm(aluno, 2_000, passado.atDay(1));
        pagarEm(aluno, 300, hoje);
        pagarEm(alunoDe(bia), 700, dois.atDay(1));
        // Era da Bia quando pagou o mês passado e hoje é da Ana: o mês é da Bia.
        UUID trocado = alunoDe(bia);
        pagarEm(trocado, 900, passado.atDay(1));
        editarResponsavel(trocado, ana);

        // Do mês atual para trás, só os meses com pagamento dos alunos dela.
        assertThat(meses(ana, "10")).containsExactly(este + "/300/30", passado + "/2000/200", tres + "/1000/100");
        assertThat(meses(bia, "10")).containsExactly(este + "/0/-", passado + "/900/90", dois + "/700/70");

        api.put(repasseDoMembro(ana), admin, desde("10", passado), 204);
        assertThat(resumo(tres, ana)).isEqualTo("1000/-/-");
        assertThat(resumo(passado, ana)).isEqualTo("2000/10/200");
        assertThat(resumo(este, ana)).isEqualTo("300/10/30");
        assertThat(meses(ana, "20")).isEmpty();

        // Tentar de novo o mesmo pedido não grava nem audita; outro mês ou outro valor com mês é recusado.
        api.put(repasseDoMembro(ana), admin, desde("10", passado), 204);
        assertThat(eventos("REPASSE_PERCENTUAL_ALTERADO")).isEqualTo(1);
        assertThat(codigo(api.put(repasseDoMembro(ana), admin, desde("10", tres), 409))).isEqualTo("REPASSE_JA_DEFINIDO");
        assertThat(codigo(api.put(repasseDoMembro(ana), admin, desde("20", este), 409))).isEqualTo("REPASSE_JA_DEFINIDO");

        porcentagem(ana, "50");
        assertThat(resumo(tres, ana)).isEqualTo("1000/-/-");
        assertThat(resumo(passado, ana)).isEqualTo("2000/10/200");
        assertThat(resumo(este, ana)).isEqualTo("300/50/150");

        // Tirar a porcentagem não devolve o direito de escolher o mês.
        api.put(repasseDoMembro(ana), admin, Collections.singletonMap("percentual", null), 204);
        assertThat(meses(ana, "30")).isEmpty();
        api.put(repasseDoMembro(ana), admin, desde("30", tres), 409);
        assertThat(resumo(passado, ana)).isEqualTo("2000/10/200");
    }

    @Test
    void mesDaPrimeiraPorcentagemFuturoSemDadoOuSemPermissaoERecusado() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode financeiro = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR", "EQUIPE_LER"), false);
        JsonNode estranho = api.novoTreinador();
        YearMonth este = YearMonth.from(hoje);
        pagarEm(alunoDe(ana), 1_000, passado.atDay(1));
        String caminho = repasseDoMembro(ana);

        api.put(caminho, admin, desde("10", este.plusMonths(1)), 400);
        api.put(caminho, admin, Map.of("percentual", "10", "aPartirDe", "2026-13"), 400);
        api.put(caminho, admin, Map.of("percentual", "10", "aPartirDe", 202610), 400);
        assertThat(codigo(api.put(caminho, admin, desde("10", passado.minusMonths(1)), 422)))
                .isEqualTo("REPASSE_MES_SEM_DADO");
        Map<String, Object> semPorcentagem = new LinkedHashMap<>();
        semPorcentagem.put("percentual", null);
        semPorcentagem.put("aPartirDe", passado.toString());
        api.put(caminho, admin, semPorcentagem, 422);
        api.put(caminho, financeiro, desde("10", passado), 403);
        api.put(caminho, estranho, desde("10", passado), 404);
        assertThat(guardados("membro_id", idDoUsuario(ana))).isZero();
        assertThat(eventos("REPASSE_PERCENTUAL_ALTERADO")).isZero();

        // O mês atual vale mesmo sem nada recebido ainda.
        assertThat(meses(ana, "10")).containsExactly(este + "/0/-", passado + "/1000/100");
        api.put(caminho, admin, desde("10", este), 204);
        assertThat(resumo(passado, ana)).isEqualTo("1000/-/-");
    }

    @Test
    void duasPrimeirasDefinicoesAoMesmoTempoSoUmaVale() throws Exception {
        JsonNode ana = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        pagarEm(alunoDe(ana), 1_000, passado.atDay(1));
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> a = pool.submit(() -> { largada.await(); return gravar(ana, desde("10", passado)); });
            Future<Integer> b = pool.submit(() -> { largada.await(); return gravar(ana, desde("20", YearMonth.from(hoje))); });
            largada.countDown();
            assertThat(List.of(a.get(), b.get())).containsExactlyInAnyOrder(204, 409);
        } finally {
            pool.shutdownNow();
        }
        assertThat(guardados("membro_id", idDoUsuario(ana))).isEqualTo(1);
        assertThat(eventos("REPASSE_PERCENTUAL_ALTERADO")).isEqualTo(1);
    }

    private int gravar(JsonNode quem, Map<String, Object> corpo) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.put(repasseDoMembro(quem)).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andReturn().getResponse().getStatus();
    }
}
