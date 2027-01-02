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
 * Item 24 parte 3: pagamento parcial e desconto nas próximas N mensalidades: centavos batendo entre Visão geral, Movimentações e
 * Cobranças, toque repetido e simultâneo, desfazer, renegociação, troca de plano, adiantar e rotina com desconto pendente,
 * anonimização e isolamento. Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class DescontoEParcialIntegrationTest extends AbstractIntegrationTest {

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

    private UUID aluno(String nome) throws Exception {
        return api.criarAluno(admin, nome);
    }

    private UUID aluno() throws Exception {
        return aluno("Aluno Fictício " + UUID.randomUUID());
    }

    private JsonNode contratar(UUID aluno, JsonNode plano) throws Exception {
        return api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
    }

    private List<JsonNode> cobrancas(UUID aluno) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/alunos/" + aluno + "/cobrancas", admin, 200).forEach(lista::add);
        lista.sort(Comparator.comparing((JsonNode c) -> c.get("vencimento").asString())
                .thenComparing(c -> c.get("tipo").asString()));
        return lista;
    }

    private List<JsonNode> mensalidades(UUID aluno) throws Exception {
        return cobrancas(aluno).stream().filter(c -> "MENSALIDADE".equals(c.get("tipo").asString())).toList();
    }

    private List<Long> valores(UUID aluno) throws Exception {
        return mensalidades(aluno).stream().map(c -> c.get("valorCentavos").asLong()).toList();
    }

    private JsonNode atual(UUID aluno, JsonNode cobranca) throws Exception {
        return cobrancas(aluno).stream().filter(c -> id(c).equals(id(cobranca))).findFirst().orElseThrow();
    }

    private JsonNode contratacao(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/contratacoes", admin, 200).get(0);
    }

    private static String id(JsonNode n) {
        return n.get("id").asString();
    }

    private static String codigo(JsonNode erro) {
        return erro.path("codigo").asString();
    }

    private String conta() throws Exception {
        return id(api.post("/financeiro/contas", admin, Map.of("nome", "Banco fictício " + UUID.randomUUID(), "tipo", "BANCO",
                "saldoInicialCentavos", 0, "dataInicial", hoje.minusDays(30).toString()), 200));
    }

    private long saldo(String conta) throws Exception {
        for (JsonNode c : api.get("/financeiro/contas", admin, 200).get("contas")) {
            if (c.get("id").asString().equals(conta)) {
                return c.get("saldoCentavos").asLong();
            }
        }
        throw new AssertionError("Conta fora da lista.");
    }

    private Map<String, Object> parcial(JsonNode cobranca, long valor, String conta) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("versao", cobranca.get("versao").asLong());
        corpo.put("valorCentavos", valor);
        corpo.put("data", hoje.toString());
        corpo.put("forma", "PIX_DIRETO");
        corpo.put("contaId", conta);
        return corpo;
    }

    private static String rotaDoParcial(JsonNode cobranca) {
        return "/cobrancas/" + id(cobranca) + "/pagamento-parcial";
    }

    private JsonNode pagarParte(JsonNode cobranca, long valor) throws Exception {
        return api.post(rotaDoParcial(cobranca), admin, parcial(cobranca, valor, null), 201);
    }

    private void baixar(JsonNode cobranca, int esperado) throws Exception {
        api.post("/cobrancas/" + id(cobranca) + "/baixa-manual", admin, Map.of("data", hoje.toString(), "forma", "DINHEIRO",
                "versao", cobranca.get("versao").asLong()), esperado);
    }

    private JsonNode acao(JsonNode cobranca, String acao, int esperado) throws Exception {
        return api.post("/cobrancas/" + id(cobranca) + "/" + acao, admin,
                Map.of("motivo", "Motivo fictício", "versao", cobranca.get("versao").asLong()), esperado);
    }

    private int eventos(String acao) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where acao = ? "
                + "and consultoria_id = (select consultoria_id from usuario where id = ?::uuid)", Integer.class, acao,
                admin.get("usuario").get("id").asString());
        return n == null ? 0 : n;
    }

    private UUID consultoriaDe(UUID aluno) {
        return jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
    }

    /** Os três lugares que têm de concordar: lista de Cobranças, Visão geral e Movimentações. */
    private void conferirTotais(long recebido, long emAberto) throws Exception {
        JsonNode totais = api.get("/financeiro/cobrancas", admin, 200).get("totais");
        assertThat(totais.get("pagoCentavos").asLong()).as("cobranças pagas").isEqualTo(recebido);
        assertThat(totais.get("emAbertoCentavos").asLong()).as("cobranças em aberto").isEqualTo(emAberto);
        assertThat(totais.get("totalCentavos").asLong()).as("total").isEqualTo(recebido + emAberto);
        JsonNode cartoes = api.get("/financeiro/painel", admin, 200).get("cartoes");
        assertThat(cartoes.get("recebidoCentavos").asLong()).as("visão geral, recebido").isEqualTo(recebido);
        assertThat(cartoes.get("aReceberCentavos").asLong()).as("visão geral, a receber").isEqualTo(emAberto);
        assertThat(api.get("/financeiro/extrato", admin, 200).get("entrouCentavos").asLong()).as("movimentações")
                .isEqualTo(recebido);
    }

    private int disparar(String caminho, Map<String, Object> corpo) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andReturn().getResponse().getStatus();
    }

    private List<Integer> juntos(String a, Map<String, Object> corpoA, String b, Map<String, Object> corpoB) throws Exception {
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> um = pool.submit(() -> { largada.await(); return disparar(a, corpoA); });
            Future<Integer> outro = pool.submit(() -> { largada.await(); return disparar(b, corpoB); });
            largada.countDown();
            return List.of(um.get(), outro.get());
        } finally {
            pool.shutdownNow();
        }
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = id(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200));
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- pagamento parcial ----

    @Test
    void parcialDeixaORestoAbertoComOMesmoVencimentoEOsTotaisBatemNosCentavos() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_001));
        JsonNode antes = mensalidades(aluno).get(0);
        String conta = conta();

        JsonNode previa = api.post(rotaDoParcial(antes) + "/previa", admin, Map.of("valorCentavos", 3_334), 200);
        assertThat(previa.get("valorAtualCentavos").asLong()).isEqualTo(10_001);
        assertThat(previa.get("recebidoCentavos").asLong()).isEqualTo(3_334);
        assertThat(previa.get("restanteCentavos").asLong()).isEqualTo(6_667);
        assertThat(previa.get("vencimento").asString()).isEqualTo(antes.get("vencimento").asString());
        assertThat(atual(aluno, antes)).isEqualTo(antes);
        conferirTotais(0, 10_001);

        Map<String, Object> corpo = parcial(antes, 3_334, conta);
        JsonNode feito = api.post(rotaDoParcial(antes), admin, corpo, 201);
        JsonNode resto = feito.get("cobranca");
        JsonNode parte = feito.get("recebimento");
        assertThat(resto.get("id")).isEqualTo(antes.get("id"));
        assertThat(resto.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(resto.get("valorCentavos").asLong()).isEqualTo(6_667);
        assertThat(resto.get("recebidoEmParteCentavos").asLong()).isEqualTo(3_334);
        assertThat(resto.get("vencimento")).isEqualTo(antes.get("vencimento"));
        assertThat(resto.get("competencia")).isEqualTo(antes.get("competencia"));
        assertThat(resto.get("valorOriginalCentavos").isNull()).isTrue();
        assertThat(parte.get("situacao").asString()).isEqualTo("PAGA");
        assertThat(parte.get("valorCentavos").asLong()).isEqualTo(3_334);
        assertThat(parte.get("parcialDeId")).isEqualTo(antes.get("id"));
        assertThat(parte.get("vencimento")).isEqualTo(antes.get("vencimento"));
        // A marca de contrato só vai na resposta do aluno: a linha paga é AVULSA com contratação e mesmo assim não é de contrato.
        JsonNode doAluno = api.get("/aluno/financeiro", api.convidarEEntrar(admin, aluno), 200).get("historico").get(0);
        assertThat(doAluno.get("id")).isEqualTo(parte.get("id"));
        assertThat(doAluno.get("doContrato").asBoolean()).isFalse();

        // O segundo toque chega com a versão velha e não lança de novo; outro valor no mesmo pedido é recusado.
        assertThat(api.post(rotaDoParcial(antes), admin, corpo, 200).get("recebimento").get("id")).isEqualTo(parte.get("id"));
        corpo.put("valorCentavos", 1_000);
        assertThat(codigo(api.post(rotaDoParcial(antes), admin, corpo, 409))).isEqualTo("PEDIDO_JA_USADO");
        assertThat(cobrancas(aluno)).hasSize(2);
        assertThat(eventos("COBRANCA_PAGA_EM_PARTE")).isEqualTo(1);

        conferirTotais(3_334, 6_667);
        assertThat(saldo(conta)).isEqualTo(3_334);
        JsonNode painel = api.get("/financeiro/painel", admin, 200);
        assertThat(painel.get("porPlano").get(0).get("valorCentavos").asLong()).isEqualTo(3_334);
        assertThat(painel.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(painel.get("cartoes").get("valorMedioPorAlunoCentavos").asLong()).isEqualTo(3_334);

        baixar(resto, 200);
        conferirTotais(10_001, 0);
        assertThat(api.get("/financeiro/painel", admin, 200).get("cartoes").get("valorMedioPorAlunoCentavos").asLong())
                .isEqualTo(10_001);
    }

    @Test
    void parcialNumaComDescontoEDesfazerDevolvemOValorSemMexerNoDesconto() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_001));
        JsonNode c = mensalidades(aluno).get(0);
        c = api.post("/cobrancas/" + id(c) + "/desconto", admin, Map.of("percentual", 10, "versao", c.get("versao").asLong()), 200);
        assertThat(c.get("valorCentavos").asLong()).isEqualTo(9_001);

        JsonNode feito = pagarParte(c, 3_001);
        assertThat(feito.get("cobranca").get("valorCentavos").asLong()).isEqualTo(6_000);
        assertThat(feito.get("cobranca").get("valorOriginalCentavos").asLong()).as("o de antes do desconto e da parte").isEqualTo(10_001);
        conferirTotais(3_001, 6_000);

        JsonNode parte = feito.get("recebimento");
        // Com o resto em aberto, estornar ou contestar a parte sumiria com a dívida.
        assertThat(codigo(acao(parte, "estornar", 409))).isEqualTo("PAGAMENTO_PARCIAL");
        assertThat(codigo(acao(parte, "contestar", 409))).isEqualTo("PAGAMENTO_PARCIAL");
        assertThat(acao(parte, "desfazer-baixa", 200).get("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(acao(parte, "desfazer-baixa", 200).get("situacao").asString()).isEqualTo("CANCELADA");

        JsonNode voltou = atual(aluno, c);
        assertThat(voltou.get("valorCentavos").asLong()).isEqualTo(9_001);
        assertThat(voltou.get("valorOriginalCentavos").asLong()).isEqualTo(10_001);
        assertThat(voltou.get("recebidoEmParteCentavos").isNull()).isTrue();
        assertThat(eventos("COBRANCA_BAIXA_DESFEITA")).isEqualTo(1);
        conferirTotais(0, 9_001);
    }

    @Test
    void descontoDepoisDoParcialGuardaOValorOriginalVerdadeiro() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_001));
        JsonNode resto = pagarParte(mensalidades(aluno).get(0), 3_001).get("cobranca");
        JsonNode c = api.post("/cobrancas/" + id(resto) + "/desconto", admin,
                Map.of("valorCentavos", 1_000, "versao", resto.get("versao").asLong()), 200);
        assertThat(c.get("valorCentavos").asLong()).isEqualTo(6_000);
        assertThat(c.get("valorOriginalCentavos").asLong()).isEqualTo(10_001);
        assertThat(c.get("recebidoEmParteCentavos").asLong()).isEqualTo(3_001);
    }

    @Test
    void canceladaQueJaRecebeuParteCobreOPeriodoNaSaidaENaRetomada() throws Exception {
        LocalDate inicio = hoje.minusDays(10);
        for (String caso : new String[]{"com parte", "parte estornada", "sem parte"}) {
            boolean cobre = "com parte".equals(caso);
            UUID aluno = aluno();
            JsonNode plano = api.post("/financeiro/planos", admin, Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 10_000,
                    "periodicidade", "MENSAL", "tempoMinimoMeses", 3), 200);
            JsonNode com = api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", id(plano),
                    "inicio", inicio.toString(), "diaVencimento", hoje.getDayOfMonth(), "gerarMesesAnteriores", true), 200);
            JsonNode c = mensalidades(aluno).get(0);
            if ("sem parte".equals(caso)) {
                acao(c, "cancelar", 200);
            } else {
                JsonNode feito = pagarParte(c, 4_000);
                JsonNode parte = atual(aluno, feito.get("recebimento"));
                assertThat(parte.get("parcialDeSituacao").asString()).isEqualTo("ABERTA");
                acao(feito.get("cobranca"), "cancelar", 200);
                // Com a original fora de aberto não há para onde devolver o valor: a saída é estornar ou contestar.
                assertThat(atual(aluno, parte).get("parcialDeSituacao").asString()).isEqualTo("CANCELADA");
                JsonNode recusa = acao(parte, "desfazer-baixa", 409);
                assertThat(codigo(recusa)).isEqualTo("PARCIAL_NAO_DESFAZIVEL");
                assertThat(recusa.toString()).contains("Marcar estorno");
                if (!cobre) {
                    assertThat(acao(parte, "estornar", 200).get("situacao").asString()).isEqualTo("ESTORNADA");
                    acao(parte, "estornar", 200);
                    JsonNode original = atual(aluno, c);
                    assertThat(original.get("recebidoEmParteCentavos").isNull()).as("nada ficou com o treinador").isTrue();
                    assertThat(original.get("valorCentavos").asLong()).as("o estorno não volta ao que falta").isEqualTo(6_000);
                    assertThat(original.get("valorOriginalCentavos").asLong()).isEqualTo(10_000);
                }
            }

            boolean vigente = api.get("/contratacoes/" + id(com) + "/previa-de-encerramento", admin, 200).get("opcoes").valueStream()
                    .filter(o -> "VIGENTE".equals(o.get("opcao").asString())).findFirst().orElseThrow().get("disponivel").asBoolean();
            assertThat(vigente).as("mês vigente cobrável de novo, " + caso).isEqualTo(!cobre);

            com = api.post("/contratacoes/" + id(com) + "/pausar", admin, Map.of("versao", com.get("versao").asLong()), 200);
            api.post("/contratacoes/" + id(com) + "/retomar", admin, Map.of("versao", com.get("versao").asLong()), 200);
            LocalDate ancora = jdbc.queryForObject("select ancora from contratacao_aluno where id = ?::uuid", LocalDate.class, id(com));
            assertThat(ancora).as("recomeço, " + caso).isEqualTo(cobre ? inicio.plusMonths(1) : hoje);
        }
    }

    @Test
    void parcialRecusaOQueNaoSeApliCaEOValorQueQuita() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_000));
        JsonNode c = mensalidades(aluno).get(0);
        for (long valor : new long[]{0, -1, 10_000, 10_001}) {
            assertThat(codigo(api.post(rotaDoParcial(c), admin, parcial(c, valor, null), 422))).isEqualTo("PARCIAL_INVALIDO");
        }
        Map<String, Object> futura = parcial(c, 100, null);
        futura.put("data", hoje.plusDays(1).toString());
        assertThat(codigo(api.post(rotaDoParcial(c), admin, futura, 422))).isEqualTo("COBRANCA_INVALIDA");
        Map<String, Object> velha = parcial(c, 100, null);
        velha.put("versao", c.get("versao").asLong() + 7);
        assertThat(codigo(api.post(rotaDoParcial(c), admin, velha, 409))).isEqualTo("CONFLITO_EDICAO");

        JsonNode soLeitura = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        api.post(rotaDoParcial(c), soLeitura, parcial(c, 100, null), 403);
        JsonNode outro = api.novoTreinador();
        api.post(rotaDoParcial(c) + "/previa", outro, Map.of("valorCentavos", 100), 404);
        api.post(rotaDoParcial(c), outro, parcial(c, 100, null), 404);

        baixar(c, 200);
        assertThat(codigo(api.post(rotaDoParcial(c), admin, parcial(atual(aluno, c), 100, null), 409)))
                .isEqualTo("AJUSTE_INDISPONIVEL");
        assertThat(cobrancas(aluno)).hasSize(1);
    }

    @Test
    void doisToquesOuParcialJuntoComABaixaNaoCobramDuasVezes() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_000));
        JsonNode c = mensalidades(aluno).get(0);
        Map<String, Object> corpo = parcial(c, 4_000, null);
        assertThat(juntos(rotaDoParcial(c), corpo, rotaDoParcial(c), corpo)).containsExactlyInAnyOrder(201, 200);
        assertThat(cobrancas(aluno)).hasSize(2);

        JsonNode resto = atual(aluno, c);
        List<Integer> status = juntos(rotaDoParcial(c), parcial(resto, 1_000, null), "/cobrancas/" + id(c) + "/baixa-manual",
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", resto.get("versao").asLong()));
        assertThat(status).filteredOn(s -> s == 409).hasSize(1);
        JsonNode totais = api.get("/financeiro/cobrancas", admin, 200).get("totais");
        assertThat(totais.get("totalCentavos").asLong()).isEqualTo(10_000);
    }

    @Test
    void renegociarORestoUsaSoOQueFaltaEAParteRecebidaContinuaPaga() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_000));
        JsonNode c = mensalidades(aluno).get(0);
        JsonNode feito = pagarParte(c, 2_500);
        JsonNode resto = feito.get("cobranca");
        Map<String, Object> acordo = new LinkedHashMap<>();
        acordo.put("itens", List.of(Map.of("cobrancaId", id(resto), "versao", resto.get("versao").asLong())));
        acordo.put("acrescimoCentavos", 0);
        acordo.put("descontoCentavos", 0);
        acordo.put("parcelas", 1);
        // Hoje: o "a receber" do painel é o do mês, e o teste não pode depender do dia.
        acordo.put("primeiroVencimento", hoje.toString());
        acordo.put("pedidoId", UUID.randomUUID().toString());
        acordo.put("motivo", "Motivo fictício");

        assertThat(api.post("/cobrancas/renegociar", admin, acordo, 201).get("totalCentavos").asLong()).isEqualTo(7_500);

        conferirTotais(2_500, 7_500);
        assertThat(codigo(acao(feito.get("recebimento"), "desfazer-baixa", 409))).isEqualTo("PARCIAL_NAO_DESFAZIVEL");
        JsonNode parcela = cobrancas(aluno).stream().filter(n -> "RENEGOCIACAO".equals(n.get("tipo").asString()))
                .findFirst().orElseThrow();
        assertThat(parcela.get("ajuste").get("parcialPermitido").asBoolean()).isFalse();
        assertThat(codigo(api.post(rotaDoParcial(parcela), admin, parcial(parcela, 100, null), 409)))
                .isEqualTo("AJUSTE_INDISPONIVEL");

        api.post("/cobrancas/acordos/" + parcela.get("acordoId").asString() + "/desfazer", admin,
                Map.of("motivo", "Motivo fictício"), 200);
        assertThat(atual(aluno, c).get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(atual(aluno, c).get("valorCentavos").asLong()).isEqualTo(7_500);
        acao(feito.get("recebimento"), "desfazer-baixa", 200);
        conferirTotais(0, 10_000);
    }

    @Test
    void naParcelaUnicaOParcialNaoEncerraEAQuitacaoDoRestoEncerra() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("PARCELA_UNICA", 5_000));
        JsonNode c = mensalidades(aluno).get(0);

        JsonNode resto = pagarParte(c, 2_000).get("cobranca");
        assertThat(contratacao(aluno).get("situacao").asString()).isEqualTo("ATIVA");

        baixar(resto, 200);
        assertThat(contratacao(aluno).get("situacao").asString()).isEqualTo("ENCERRADA");
        conferirTotais(5_000, 0);
    }

    @Test
    void parcialDeAvulsaFechaOsTotaisSemContarPagante() throws Exception {
        UUID aluno = aluno();
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Avulsa fictícia", "valorCentavos", 999,
                "primeiroVencimento", hoje.toString(), "parcelas", 1), 201);

        pagarParte(cobrancas(aluno).get(0), 333);

        conferirTotais(333, 666);
        assertThat(api.get("/financeiro/painel", admin, 200).get("cartoes").get("alunosPagantes").asLong()).isZero();
    }

    @Test
    void contratoFechadoRecusaParcialEDesconto() throws Exception {
        ContratoDeTeste contrato = new ContratoDeTeste(api, admin);
        UUID aluno = contrato.aluno();
        JsonNode criada = contrato.contratar(aluno, ContratoDeTeste.corpo(contrato.plano("TRIMESTRAL"), "SALDO_ABERTO", 100_000L,
                ContratoDeTeste.entrada(20_000, hoje, false, null), null), 200);
        JsonNode entrada = cobrancas(aluno).get(0);

        assertThat(entrada.get("ajuste").get("parcialPermitido").asBoolean()).isFalse();
        assertThat(codigo(api.post(rotaDoParcial(entrada), admin, parcial(entrada, 100, null), 409)))
                .isEqualTo("AJUSTE_INDISPONIVEL");
        assertThat(codigo(api.post(rotaDoDesconto(criada) + "/previa", admin, pedidoDeDesconto(criada, 1, 100L, null), 409)))
                .isEqualTo("CONTRATO_FECHADO_NAO_ALTERA");
    }

    @Test
    void aSaidaPorMesesQueFaltamSomaSoORestoDaqueRecebeuParte() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = api.post("/financeiro/planos", admin, Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos",
                10_000, "periodicidade", "MENSAL", "tempoMinimoMeses", 3, "regraDeSaida", "Regra fictícia."), 200);
        JsonNode contratacao = contratar(aluno, plano);
        pagarParte(mensalidades(aluno).get(0), 4_000);

        JsonNode previa = api.get("/contratacoes/" + id(contratacao) + "/previa-de-encerramento", admin, 200);

        for (JsonNode opcao : previa.get("opcoes")) {
            if ("FALTAM".equals(opcao.get("opcao").asString())) {
                assertThat(opcao.get("valorCentavos").asLong()).isEqualTo(26_000);
                return;
            }
        }
        throw new AssertionError("Sem a opção FALTAM: " + previa);
    }

    @Test
    void trocaDePlanoMantemAQueJaRecebeuParte() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        pagarParte(mensalidades(aluno).get(0), 3_000);
        Map<String, Object> troca = new LinkedHashMap<>();
        troca.put("planoComercialId", id(plano("MENSAL", 20_000)));
        troca.put("efeito", "IMEDIATO");
        troca.put("versao", contratacao.get("versao").asLong());

        JsonNode feita = api.post("/contratacoes/" + id(contratacao) + "/trocar-plano", admin, troca, 200);

        assertThat(feita.get("cobrancas").get(0).get("motivo").asString()).isEqualTo("PAGA_EM_PARTE");
        assertThat(valores(aluno)).containsExactly(7_000L);
    }

    @Test
    void naInadimplenciaPorContagemOParcialNaoContaComoOutraCobranca() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_000));
        jdbc.update("update cobranca_aluno set vencimento = ? where aluno_id = ?::uuid", hoje.minusDays(1), aluno.toString());
        pagarParte(mensalidades(aluno).get(0), 4_000);

        assertThat(api.get("/financeiro/numeros", admin, 200).get("inadimplenciaPercentual").asDouble()).isEqualTo(100.0);
    }

    @Test
    void parteContestadaComAOriginalReabertaDizComoSair() throws Exception {
        UUID aluno = aluno();
        contratar(aluno, plano("MENSAL", 10_000));
        JsonNode feito = pagarParte(mensalidades(aluno).get(0), 4_000);
        JsonNode resto = feito.get("cobranca");
        baixar(resto, 200);
        assertThat(acao(feito.get("recebimento"), "desfazer-baixa", 409).toString()).contains("desfaça antes a baixa dela");
        JsonNode contestada = acao(feito.get("recebimento"), "contestar", 200);
        acao(atual(aluno, resto), "desfazer-baixa", 200);

        JsonNode recusa = acao(contestada, "estornar", 409);
        assertThat(codigo(recusa)).isEqualTo("PAGAMENTO_PARCIAL");
        assertThat(recusa.toString()).contains("Manter paga");
        assertThat(acao(contestada, "desfazer-baixa", 409).toString()).contains("Manter paga");

        acao(acao(contestada, "manter-paga", 200), "desfazer-baixa", 200);
        conferirTotais(0, 10_000);
    }

    // ---- desconto nas próximas N ----

    private static Map<String, Object> pedidoDeDesconto(JsonNode contratacao, int quantidade, Long valor, Integer percentual) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("quantidade", quantidade);
        corpo.put("valorCentavos", valor);
        corpo.put("percentual", percentual);
        corpo.put("motivo", "Motivo fictício");
        corpo.put("versao", contratacao.get("versao").asLong());
        return corpo;
    }

    private static String rotaDoDesconto(JsonNode contratacao) {
        return "/contratacoes/" + id(contratacao) + "/desconto";
    }

    /** O corpo da confirmação: o da prévia, o pedido e as abertas que ela mostrou como descontadas. */
    private Map<String, Object> confirmacao(JsonNode contratacao, int quantidade, Long valor, Integer percentual) throws Exception {
        Map<String, Object> corpo = pedidoDeDesconto(contratacao, quantidade, valor, percentual);
        JsonNode previa = api.post(rotaDoDesconto(contratacao) + "/previa", admin, corpo, 200);
        List<Map<String, Object>> vistas = new ArrayList<>();
        previa.get("cobrancas").forEach(i -> {
            if (!i.get("cobrancaId").isNull() && i.get("mantida").isNull()) {
                vistas.add(Map.of("cobrancaId", i.get("cobrancaId").asString(), "versao", i.get("versao").asLong()));
            }
        });
        corpo.put("vistas", vistas);
        corpo.put("pedidoId", UUID.randomUUID().toString());
        return corpo;
    }

    private Map<String, Object> adiantamento(JsonNode contratacao) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("quantidade", 1);
        corpo.put("versao", contratacao.get("versao").asLong());
        JsonNode previa = api.post("/contratacoes/" + id(contratacao) + "/adiantar/previa", admin, corpo, 200);
        corpo.put("primeiraCompetencia", previa.get("novas").get(0).get("competencia").asString());
        return corpo;
    }

    @Test
    void descontoMostraAntesEDepoisValeNasAbertasENasProximasEAcaba() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_001));
        List<JsonNode> antes = cobrancas(aluno);

        JsonNode previa = api.post(rotaDoDesconto(contratacao) + "/previa", admin, pedidoDeDesconto(contratacao, 3, null, 10), 200);

        assertThat(previa.get("cobrancas")).hasSize(3);
        assertThat(previa.get("pendentes").asInt()).isEqualTo(2);
        assertThat(previa.get("totalAntesCentavos").asLong()).isEqualTo(30_003);
        assertThat(previa.get("totalDepoisCentavos").asLong()).isEqualTo(27_003);
        assertThat(previa.get("cobrancas").get(1).get("cobrancaId").isNull()).isTrue();
        assertThat(previa.get("cobrancas").get(2).get("valorDepoisCentavos").asLong()).isEqualTo(9_001);
        assertThat(cobrancas(aluno)).as("a prévia não grava").isEqualTo(antes);
        assertThat(contratacao(aluno).get("desconto").isNull()).isTrue();

        Map<String, Object> corpo = confirmacao(contratacao, 3, null, 10);
        JsonNode feito = api.post(rotaDoDesconto(contratacao), admin, corpo, 201);
        assertThat(feito.get("contratacao").get("desconto").get("restantes").asInt()).isEqualTo(2);
        assertThat(api.post(rotaDoDesconto(contratacao), admin, corpo, 200).get("repetido").asBoolean()).isTrue();
        assertThat(valores(aluno)).containsExactly(9_001L);
        conferirTotais(0, 9_001);
        assertThat(eventos("DESCONTO_POR_COBRANCAS_DADO")).isEqualTo(1);

        // Adiantar consome uma sem subir a versão: o segundo toque do adiantar continua sendo só repetido.
        contratacao = contratacao(aluno);
        Map<String, Object> adiantar = adiantamento(contratacao);
        api.post("/contratacoes/" + id(contratacao) + "/adiantar", admin, adiantar, 201);
        api.post("/contratacoes/" + id(contratacao) + "/adiantar", admin, adiantar, 200);
        assertThat(contratacao(aluno).get("desconto").get("restantes").asInt()).isEqualTo(1);

        rotina.rodarNa(consultoriaDe(aluno), hoje.plusMonths(3));

        assertThat(valores(aluno)).containsExactly(9_001L, 9_001L, 9_001L, 10_001L);
        assertThat(mensalidades(aluno).get(2).get("valorOriginalCentavos").asLong()).isEqualTo(10_001);
        assertThat(contratacao(aluno).get("desconto").isNull()).isTrue();
    }

    @Test
    void comDescontoPendenteRecusaOutroTrocaEValorMenorEOCancelarTiraSoOPendente() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        baixar(mensalidades(aluno).get(0), 200);
        JsonNode paga = mensalidades(aluno).get(0);
        Map<String, Object> corpo = confirmacao(contratacao, 2, 3_000L, null);
        JsonNode feito = api.post(rotaDoDesconto(contratacao), admin, corpo, 201);
        assertThat(feito.get("pendentes").asInt()).isEqualTo(2);
        assertThat(mensalidades(aluno).get(0)).as("paga não muda").isEqualTo(paga);
        JsonNode com = contratacao(aluno);

        assertThat(codigo(api.post(rotaDoDesconto(com) + "/previa", admin, pedidoDeDesconto(com, 1, 100L, null), 409)))
                .isEqualTo("DESCONTO_JA_EM_ANDAMENTO");
        Map<String, Object> troca = new LinkedHashMap<>();
        troca.put("planoComercialId", id(plano("MENSAL", 20_000)));
        troca.put("efeito", "IMEDIATO");
        troca.put("versao", com.get("versao").asLong());
        assertThat(codigo(api.post("/contratacoes/" + id(com) + "/trocar-plano/previa", admin, troca, 409)))
                .isEqualTo("DESCONTO_PENDENTE");
        Map<String, Object> menor = new LinkedHashMap<>();
        menor.put("valorCentavos", 3_000);
        menor.put("motivoValor", "Motivo fictício");
        menor.put("diaVencimento", hoje.getDayOfMonth());
        menor.put("versao", com.get("versao").asLong());
        assertThat(codigo(api.put("/contratacoes/" + id(com), admin, menor, 409))).isEqualTo("DESCONTO_PENDENTE");

        // Pausar e retomar guardam o pendente; a adiantada depois disso sai com desconto.
        JsonNode pausada = api.post("/contratacoes/" + id(com) + "/pausar", admin, Map.of("versao", com.get("versao").asLong()), 200);
        JsonNode ativa = api.post("/contratacoes/" + id(com) + "/retomar", admin,
                Map.of("versao", pausada.get("versao").asLong()), 200);
        assertThat(ativa.get("desconto").get("restantes").asInt()).isEqualTo(2);
        api.post("/contratacoes/" + id(com) + "/adiantar", admin, adiantamento(contratacao(aluno)), 201);
        assertThat(valores(aluno)).containsExactly(10_000L, 7_000L);

        Map<String, Object> cancelar = Map.of("pedidoId", corpo.get("pedidoId"));
        JsonNode sem = api.post(rotaDoDesconto(com) + "/cancelar", admin, cancelar, 200);
        assertThat(sem.get("desconto").isNull()).isTrue();
        api.post(rotaDoDesconto(com) + "/cancelar", admin, cancelar, 200);
        assertThat(eventos("DESCONTO_POR_COBRANCAS_CANCELADO")).isEqualTo(1);
        assertThat(codigo(api.post(rotaDoDesconto(com), admin, corpo, 409))).isEqualTo("PEDIDO_JA_USADO");
        assertThat(valores(aluno)).as("o já aplicado fica").containsExactly(10_000L, 7_000L);
    }

    @Test
    void descontoRecusaPreviaVelhaParcelaUnicaValorForaOutraConsultoriaEDoisToquesAplicamUmaVez() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        for (Map<String, Object> ruim : List.of(pedidoDeDesconto(contratacao, 1, 10_000L, null),
                pedidoDeDesconto(contratacao, 1, null, 100), pedidoDeDesconto(contratacao, 1, 100L, 10),
                pedidoDeDesconto(contratacao, 1, null, null))) {
            assertThat(codigo(api.post(rotaDoDesconto(contratacao) + "/previa", admin, ruim, 422))).isEqualTo("AJUSTE_INVALIDO");
        }
        api.post(rotaDoDesconto(contratacao) + "/previa", admin, pedidoDeDesconto(contratacao, 13, 100L, null), 400);
        JsonNode outro = api.novoTreinador();
        api.post(rotaDoDesconto(contratacao) + "/previa", outro, pedidoDeDesconto(contratacao, 1, 100L, null), 404);
        api.post(rotaDoDesconto(contratacao) + "/cancelar", outro, Map.of("pedidoId", UUID.randomUUID().toString()), 404);

        Map<String, Object> velha = confirmacao(contratacao, 1, 100L, null);
        JsonNode c = mensalidades(aluno).get(0);
        api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                Map.of("vencimento", hoje.plusDays(3).toString(), "versao", c.get("versao").asLong()), 200);
        assertThat(codigo(api.post(rotaDoDesconto(contratacao), admin, velha, 409))).isEqualTo("DESCONTO_MUDOU");
        assertThat(valores(aluno)).containsExactly(10_000L);

        Map<String, Object> corpo = confirmacao(contratacao, 2, 100L, null);
        assertThat(juntos(rotaDoDesconto(contratacao), corpo, rotaDoDesconto(contratacao), corpo))
                .containsExactlyInAnyOrder(201, 200);
        assertThat(valores(aluno)).containsExactly(9_900L);
        assertThat(contratacao(aluno).get("desconto").get("restantes").asInt()).isEqualTo(1);

        UUID unico = aluno();
        JsonNode parcelaUnica = contratar(unico, plano("PARCELA_UNICA", 5_000));
        assertThat(codigo(api.post(rotaDoDesconto(parcelaUnica) + "/previa", admin, pedidoDeDesconto(parcelaUnica, 1, 100L, null),
                409))).isEqualTo("CONTRATACAO_NAO_RECORRENTE");
    }

    @Test
    void aAbertaComDividaVencidaEDataEmpurradaNaoRecebeNemGastaODesconto() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        jdbc.update("update cobranca_aluno set vencimento = ? where aluno_id = ?::uuid", hoje.minusDays(1), aluno.toString());
        JsonNode c = mensalidades(aluno).get(0);
        api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                Map.of("vencimento", hoje.plusDays(3).toString(), "versao", c.get("versao").asLong()), 200);

        JsonNode feito = api.post(rotaDoDesconto(contratacao), admin, confirmacao(contratacao, 1, 3_000L, null), 201);

        assertThat(feito.get("pendentes").asInt()).isEqualTo(1);
        assertThat(valores(aluno)).containsExactly(10_000L);
    }

    @Test
    void aQueNasceJaVencidaNaoConsomeODescontoPendente() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        // Rotina atrasada três meses: só a mensalidade de três meses atrás existe.
        jdbc.update("update contratacao_aluno set inicio = (inicio - interval '3 months')::date, "
                + "ancora = (ancora - interval '3 months')::date where aluno_id = ?::uuid", aluno.toString());
        jdbc.update("update cobranca_aluno set competencia = (competencia - interval '3 months')::date, "
                + "vencimento = (vencimento - interval '3 months')::date where aluno_id = ?::uuid", aluno.toString());

        Map<String, Object> corpo = confirmacao(contratacao, 2, 3_000L, null);
        JsonNode previa = api.post(rotaDoDesconto(contratacao) + "/previa", admin, corpo, 200);
        assertThat(previa.get("cobrancas")).hasSize(2);
        assertThat(previa.get("totalDepoisCentavos").asLong()).isEqualTo(14_000);
        api.post(rotaDoDesconto(contratacao), admin, corpo, 201);

        rotina.rodarNa(consultoriaDe(aluno), hoje);

        assertThat(valores(aluno)).containsExactly(10_000L, 10_000L, 10_000L, 7_000L);
        assertThat(contratacao(aluno).get("desconto").get("restantes").asInt()).isEqualTo(1);
    }

    @Test
    void anonimizarApagaOsMotivosEGuardaADescricaoFixaDoParcial() throws Exception {
        String nome = "Aluno Fictício " + UUID.randomUUID();
        UUID aluno = aluno(nome);
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000));
        api.post(rotaDoDesconto(contratacao), admin, confirmacao(contratacao, 3, 100L, null), 201);
        JsonNode c = mensalidades(aluno).get(0);
        Map<String, Object> corpo = parcial(c, 1_000, null);
        corpo.put("observacao", "Observação fictícia");
        api.post(rotaDoParcial(c), admin, corpo, 201);

        JsonNode exportado = api.get("/alunos/" + aluno + "/exportacao", admin, 200).get("financeiro");
        assertThat(exportado.get("contratacoes").get(0).get("descontoMotivo").asString()).isEqualTo("Motivo fictício");
        assertThat(exportado.get("cobrancas").valueStream().filter(x -> !x.get("parcialDeId").isNull()).count()).isEqualTo(1);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);

        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid "
                + "and desconto_motivo is not null", Integer.class, aluno.toString())).isZero();
        Map<String, Object> parte = jdbc.queryForMap("select descricao, observacao, valor_centavos from cobranca_aluno "
                + "where aluno_id = ?::uuid and parcial_de_id is not null", aluno.toString());
        assertThat((String) parte.get("descricao")).startsWith("Pagamento parcial (");
        assertThat(parte.get("observacao")).isNull();
        assertThat(((Number) parte.get("valor_centavos")).longValue()).isEqualTo(1_000);
    }
}
