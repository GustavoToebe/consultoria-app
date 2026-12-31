package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.inscricoes.InscricaoRetencao;
import br.com.treinos.api.pagamentos.provedor.InfinitePayFalsa;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.locks.LockSupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Link de pagamento antes do aceite (Lote 5B), contra a InfinitePay e o Asaas de mentira: o valor é o do servidor, a baixa nasce
 * da consulta ao provedor (nunca do aviso), aviso repetido não duplica, dúvida vai para a conferência, {@code PAGO_ONLINE} não
 * muda à mão, a retenção preserva quem pagou e a aprovação vincula o pagamento à primeira cobrança sem cobrar de novo.
 */
@AutoConfigureMockMvc
class CobrancaPreAceiteIntegrationTest extends AbstractIntegrationTest {

    private static final InfinitePayFalsa INFINITE = new InfinitePayFalsa();
    private static final AsaasFalsa ASAAS = new AsaasFalsa();
    private static final String CHAVE_MATRIZ = "chave-matriz-pre-aceite-teste";
    private static final String CPF_VALIDO = "52998224725";
    private static final long VALOR_DO_PLANO = 18_990L;
    private static final long VALOR_COMBINADO = 15_000L;
    private static final String NOME = "Interessada Fictícia";

    @DynamicPropertySource
    static void apontarParaAsFalsas(DynamicPropertyRegistry r) {
        r.add("treinos.pagamentos.infinitepay.api-url", INFINITE::url);
        r.add("treinos.pagamentos.asaas.habilitado", () -> "true");
        r.add("treinos.pagamentos.asaas.url-base", ASAAS::url);
        r.add("treinos.pagamentos.asaas.api-key-matriz", () -> CHAVE_MATRIZ);
        r.add("treinos.pagamentos.asaas.url-publica", () -> "https://api.teste.local");
        r.add("treinos.pagamentos.asaas.wallet-matriz", () -> "wal_matriz_pre");
        r.add("treinos.pagamentos.asaas.wallet-socio", () -> "wal_socio_pre");
        r.add("treinos.pagamentos.asaas.percentual-socio-bps", () -> "3500");
        r.add("treinos.pagamentos.asaas.conciliacao-ativa", () -> "false");
    }

    @AfterAll
    static void desligar() {
        INFINITE.close();
        ASAAS.close();
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private CifraDePagamento cifra;
    @Autowired private ContaLocalRepositorio contasLocais;
    @Autowired private ConciliadorInfinitePay conciliadorInfinite;
    @Autowired private ConciliadorAsaas conciliadorAsaas;
    @Autowired private CancelamentoDeCobrancaAsaas cancelamentos;
    @Autowired private InscricaoRetencao retencao;
    @Autowired private AvisoDePagamentoRepositorio avisos;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private String plano;
    private ListAppender<ILoggingEvent> log;

    @BeforeEach
    void preparar() throws Exception {
        INFINITE.reiniciar();
        ASAAS.reiniciar();
        ASAAS.esperaApiKeyMatriz(CHAVE_MATRIZ);
        ASAAS.statusKyc("APPROVED", "APPROVED", null);
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
        plano = api.post("/financeiro/planos", admin, Map.of("nome", "Plano Mensal Fictício", "valorCentavos", VALOR_DO_PLANO,
                "periodicidade", "MENSAL"), 200).path("id").asString();
        log = new ListAppender<>();
        log.start();
        ((Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME)).addAppender(log);
    }

    @AfterEach
    void deixarNeutro() {
        ((Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME)).detachAppender(log);
        banco.update("update aviso_de_pagamento set situacao = 'IGNORADO', reservado_por = null, reserva_ate = null "
                + "where consultoria_id = ? and situacao = 'PENDENTE'", consultoria);
        assertThat(INFINITE.violacoes()).as("a InfinitePay real recusaria algum pedido").isEmpty();
    }

    // ---- apoio ----

    private void ligarInfinitePay() throws Exception {
        api.put("/financeiro/recebimento-online", admin, Map.of("infiniteTag", "$TREINADOR-FAKE"), 200);
    }

    private void ligarOvertrainingPay() throws Exception {
        Map<String, Object> sub = new LinkedHashMap<>();
        sub.put("tipoPessoa", "PF");
        sub.put("documento", "12345678901");
        sub.put("nomeTitular", "Treinador Fictício");
        sub.put("emailFinanceiro", "pre-aceite@teste.local");
        sub.put("telefone", "41999991111");
        sub.put("cep", "80010000");
        sub.put("enderecoResumo", "Rua Fictícia, 1");
        sub.put("endereco", "Rua Fictícia");
        sub.put("numeroEndereco", "100");
        sub.put("bairro", "Bairro Fictício");
        sub.put("dataNascimento", "1985-03-10");
        sub.put("rendaMensalCentavos", 1500000L);
        sub.put("repasseAutomatico", true);
        api.put("/financeiro/overtraining-pay", admin, sub, 200);
        String teste = api.post("/financeiro/overtraining-pay/cobranca-teste", admin, Map.of(), 200).path("cobrancaTesteId").asString();
        ASAAS.marcarPago(teste);
        api.get("/financeiro/overtraining-pay/cobranca-teste/" + teste, admin, 200);
        api.put("/financeiro/formas-de-recebimento", admin, Map.of("infinitePay", true, "overtrainingPay", true, "linkProprio", false,
                "pix", false, "manual", true), 200);
    }

    /** Interessada cadastrada à mão, sem proposta. */
    private String inscricao() throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", NOME);
        corpo.put("whatsapp", "119" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999)));
        corpo.put("email", ApiDeTeste.emailUnico("interessada"));
        corpo.put("pedidoId", UUID.randomUUID());
        return api.post("/inscricoes", admin, corpo, 201).path("id").asString();
    }

    private String comProposta(Long valorCentavos) throws Exception {
        String id = inscricao();
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("planoId", plano);
        corpo.put("valorCentavos", valorCentavos);
        corpo.put("versao", versao(id));
        api.put("/inscricoes/" + id + "/proposta", admin, corpo, 200);
        return id;
    }

    private JsonNode detalhe(String id) throws Exception {
        return api.get("/inscricoes/" + id, admin, 200);
    }

    private long versao(String id) throws Exception {
        return detalhe(id).path("versao").asLong();
    }

    private JsonNode gerar(String id, Map<String, Object> extra, int esperado) throws Exception {
        Map<String, Object> corpo = new HashMap<>(extra);
        corpo.putIfAbsent("versao", versao(id));
        return api.post("/inscricoes/" + id + "/cobranca-online", admin, corpo, esperado);
    }

    private JsonNode gerarInfinite(String id) throws Exception {
        return gerar(id, Map.of("provedor", "INFINITEPAY"), 200).path("cobrancaOnline");
    }

    private JsonNode alterarPagamento(String id, String pagamento, int esperado) throws Exception {
        JsonNode i = detalhe(id);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("situacao", i.path("situacao").asString());
        corpo.put("pagamento", pagamento);
        corpo.put("responsavelId", i.path("responsavelId").isNull() ? null : i.path("responsavelId").asString());
        corpo.put("versao", i.path("versao").asLong());
        return api.put("/inscricoes/" + id, admin, corpo, esperado);
    }

    private void encerrar(String id) throws Exception {
        encerrar(id, Map.of(), 200);
    }

    private JsonNode encerrar(String id, Map<String, Object> extra, int esperado) throws Exception {
        Map<String, Object> corpo = new HashMap<>(extra);
        corpo.putAll(Map.of("situacao", "RECUSADA", "motivo", "PRECO", "versao", versao(id)));
        return api.post("/inscricoes/" + id + "/encerrar", admin, corpo, esperado);
    }

    private void proposta(String id, String planoId, String nome, Long valorCentavos, String condicoes) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("planoId", planoId);
        corpo.put("planoNome", nome);
        corpo.put("valorCentavos", valorCentavos);
        corpo.put("condicoes", condicoes);
        corpo.put("versao", versao(id));
        api.put("/inscricoes/" + id + "/proposta", admin, corpo, 200);
    }

    private void estornarNaInfinite(String cobrancaId, String transacao) throws Exception {
        String token = banco.queryForObject("select token_aviso from credencial_pagamento where consultoria_id = ?", String.class,
                consultoria);
        mvc.perform(MockMvcRequestBuilders.post("/publico/pagamentos/infinitepay/" + token).contentType("application/json")
                .content("{\"order_nsu\":\"" + cobrancaId + "\",\"transaction_nsu\":\"" + transacao
                        + "\",\"event\":\"refunded\"}")).andExpect(status().isOk());
    }

    private JsonNode aprovar(String id, String modo, Map<String, Object> extra, int esperado) throws Exception {
        Map<String, Object> corpo = new HashMap<>(extra);
        corpo.put("versao", versao(id));
        corpo.put("modoFinanceiro", modo);
        return api.post("/inscricoes/" + id + "/aprovar", admin, corpo, esperado);
    }

    /** O aviso da InfinitePay (só gatilho) e a rodada do conciliador, com a consulta respondendo {@code valor}. */
    private void pagarNaInfinite(String cobrancaId, String transacao, long valor) throws Exception {
        INFINITE.valorDaConsulta(valor);
        String token = banco.queryForObject("select token_aviso from credencial_pagamento where consultoria_id = ?", String.class,
                consultoria);
        avisarInfinite(token, cobrancaId, transacao);
    }

    private void avisarInfinite(String token, String cobrancaId, String transacao) throws Exception {
        mvc.perform(MockMvcRequestBuilders.post("/publico/pagamentos/infinitepay/" + token).contentType("application/json")
                .content("{\"order_nsu\":\"" + cobrancaId + "\",\"transaction_nsu\":\"" + transacao + "\",\"amount\":1}"))
                .andExpect(status().isOk());
        conciliadorInfinite.processarPendentes();
    }

    private void avisarAsaas(String evento, String pagamentoId, String referencia) throws Exception {
        Map<String, Object> linha = banco.queryForMap(
                "select token_caminho, token_webhook_cifrado from subconta_asaas where consultoria_id = ?", consultoria);
        mvc.perform(MockMvcRequestBuilders.post("/publico/pagamentos/asaas/" + linha.get("token_caminho"))
                .header(AvisoAsaasController.HEADER_TOKEN, cifra.decifrar(consultoria, (String) linha.get("token_webhook_cifrado")))
                .contentType("application/json").content("{\"event\":\"" + evento + "\",\"payment\":{\"id\":\"" + pagamentoId
                        + "\",\"externalReference\":\"" + referencia + "\"}}")).andExpect(status().isOk());
        conciliadorAsaas.processarPendentes();
    }

    private static String transacao() {
        return "TX-" + UUID.randomUUID();
    }

    private long contar(String sql, Object... args) {
        Long n = banco.queryForObject(sql, Long.class, args);
        return n == null ? 0 : n;
    }

    private long eventos(String id, String tipo) {
        return contar("select count(*) from inscricao_evento where inscricao_id = ?::uuid and tipo = ?", id, tipo);
    }

    private String aviso(String transacao) {
        return banco.queryForObject("select situacao || coalesce(':' || motivo, '') from aviso_de_pagamento "
                + "where consultoria_id = ? and transacao = ?", String.class, consultoria, transacao);
    }

    private Map<String, Object> link(String cobrancaId) {
        return banco.queryForMap("select * from inscricao_cobranca where id = ?::uuid", cobrancaId);
    }

    private long alunos() {
        return contar("select count(*) from aluno where consultoria_id = ?", consultoria);
    }

    private long exclusoesNoAsaas(String prefixo) {
        return ASAAS.requisicoes().stream().filter(r -> "DELETE".equals(r.metodo()) && r.caminho().startsWith("/payments/" + prefixo)).count();
    }

    private void nadaVazou(String... proibidos) {
        String auditado = banco.queryForObject("select coalesce(string_agg(concat_ws(' ', acao, resumo, entidade), ' '), '') "
                + "from auditoria where consultoria_id = ?", String.class, consultoria);
        String logado = String.join("\n", List.copyOf(log.list).stream().map(ILoggingEvent::getFormattedMessage).toList());
        for (String p : proibidos) {
            assertThat(auditado).as("auditoria").doesNotContain(p);
            assertThat(logado).as("log").doesNotContain(p);
        }
    }

    // ---- InfinitePay ----

    @Test
    void valorPagoMenorQueODoLinkVaiParaConferir() throws Exception {
        ligarInfinitePay();
        String cobranca = gerarInfinite(comProposta(VALOR_COMBINADO)).path("id").asString();
        INFINITE.consultaResponde(InfinitePayFalsa.ModoDaConsulta.PAGO_A_MENOS);
        String transacao = transacao();

        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);

        assertThat(aviso(transacao)).isEqualTo("CONFERIR:VALOR_DIFERENTE");
        assertThat(link(cobranca).get("situacao")).isEqualTo("ABERTA");
    }

    @Test
    void linkPagoViraPagoOnlineUmaVezEAAprovacaoVinculaAPrimeiraCobrancaSemDuplicar() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        assertThat(detalhe(id).path("cobrancaOnline").isNull()).isTrue();
        assertThat(detalhe(id).path("provedoresDoLink")).extracting(JsonNode::asString).containsExactly("INFINITEPAY");

        INFINITE.esperaPreco(VALOR_COMBINADO).descricaoSemTexto(NOME);
        JsonNode gerada = gerar(id, Map.of("valorCentavos", 1), 200);
        JsonNode link = gerada.path("cobrancaOnline");
        assertThat(link.propertyNames()).containsExactlyInAnyOrder("id", "provedor", "urlPagamento", "valorCentavos", "situacao",
                "pagaEm", "paraConferir");
        assertThat(link.path("provedor").asString()).isEqualTo("INFINITEPAY");
        assertThat(link.path("situacao").asString()).isEqualTo("ABERTA");
        assertThat(link.path("valorCentavos").asLong()).isEqualTo(VALOR_COMBINADO);
        assertThat(link.path("urlPagamento").asString()).startsWith("https://");
        assertThat(gerada.path("pagamento").asString()).isEqualTo("AGUARDANDO");
        assertThat(eventos(id, "COBRANCA_ONLINE_GERADA")).isEqualTo(1);
        String cobranca = link.path("id").asString();
        String url = link.path("urlPagamento").asString();

        // Segundo link com um aberto: 409, sem chamar o provedor.
        int chamadas = INFINITE.requisicoes("/links").size();
        assertThat(gerar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("LINK_ABERTO");
        assertThat(INFINITE.requisicoes("/links")).hasSize(chamadas);

        // O sistema é o único que marca PAGO_ONLINE.
        JsonNode recusa = alterarPagamento(id, "PAGO_ONLINE", 422);
        assertThat(recusa.path("codigo").asString()).isEqualTo("PAGAMENTO_ONLINE_AUTOMATICO");
        assertThat(recusa.path("fieldErrors").path(0).path("field").asString()).isEqualTo("pagamento");

        String transacao = transacao();
        // O conciliador roda nesta thread: sem a requisição falsa do Spring Test, como no agendador (o aviso sai após o commit).
        RequestContextHolder.resetRequestAttributes();
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);
        JsonNode paga = detalhe(id);
        assertThat(paga.path("pagamento").asString()).isEqualTo("PAGO_ONLINE");
        assertThat(paga.path("situacao").asString()).as("quem aceita é a equipe").isEqualTo(gerada.path("situacao").asString());
        assertThat(paga.path("cobrancaOnline").path("situacao").asString()).isEqualTo("PAGA");
        assertThat(paga.path("cobrancaOnline").path("pagaEm").isNull()).isFalse();
        assertThat(paga.path("cobrancaOnline").path("urlPagamento").isNull()).isTrue();
        assertThat(paga.path("provedoresDoLink")).isEmpty();
        assertThat(aviso(transacao)).isEqualTo("APLICADO");
        assertThat(eventos(id, "PAGAMENTO_ONLINE_CONFIRMADO")).isEqualTo(1);
        // O aviso repetido do provedor não repete o da equipe.
        assertThat(contar("select count(*) from notificacao where consultoria_id = ? and tipo = 'INSCRICAO_PAGA'", consultoria))
                .isEqualTo(1);
        assertThat(alunos()).isZero();

        // Um segundo pagamento do mesmo link é dinheiro a mais: conferência, e a inscrição não muda.
        String outra = transacao();
        pagarNaInfinite(cobranca, outra, VALOR_COMBINADO);
        assertThat(aviso(outra)).isEqualTo("CONFERIR:COBRANCA_JA_PAGA");
        assertThat(detalhe(id).path("cobrancaOnline").path("paraConferir").asBoolean()).isTrue();
        assertThat(api.get("/financeiro/conferencias", admin, 200).path("itens").path(0).path("alunoNome").asString()).isEqualTo(NOME);

        // Pago não desmarca, não cancela, não gera outro e não vira cortesia nem cobrança futura.
        alterarPagamento(id, "AGUARDANDO", 422);
        alterarPagamento(id, "CONFIRMADO_MANUAL", 422);
        assertThat(api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, admin, 409).path("codigo").asString())
                .isEqualTo("LINK_JA_PAGO");
        assertThat(gerar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("PAGAMENTO_JA_CONFIRMADO");
        aprovar(id, "CORTESIA", Map.of(), 409);
        aprovar(id, "COBRAR_DEPOIS", Map.of("planoComercialId", plano), 409);
        aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", plano, "valorCentavos", VALOR_DO_PLANO), 422);
        assertThat(api.post("/inscricoes/" + id + "/aceitar", admin, Map.of("convidar", false, "versao", versao(id)), 409).path("codigo").asString())
                .isEqualTo("PAGAMENTO_ONLINE_USE_APROVAR");
        assertThat(alunos()).isZero();

        String aluno = aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", plano), 200).path("alunoId").asString();
        List<Map<String, Object>> cobrancas = banco.queryForList("select id, situacao, valor_centavos, provedor, forma, id_externo, "
                + "pago_em from cobranca_aluno where aluno_id = ?::uuid", aluno);
        assertThat(cobrancas).hasSize(1);
        assertThat(cobrancas.getFirst()).containsEntry("situacao", "PAGA").containsEntry("provedor", "INFINITEPAY")
                .containsEntry("forma", "PIX").containsEntry("id_externo", transacao).containsEntry("valor_centavos", VALOR_COMBINADO);
        assertThat(link(cobranca).get("cobranca_aluno_id")).isEqualTo(cobrancas.getFirst().get("id"));
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("PAGO_ONLINE");
        assertThat(contar("select count(*) from auditoria where consultoria_id = ? and acao = 'PAGAMENTO_MANUAL_REGISTRADO'",
                consultoria)).as("não é pagamento manual").isZero();

        // O provedor reenvia o aviso depois do aceite: nada muda.
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);
        assertThat(aviso(transacao)).isEqualTo("APLICADO");
        assertThat(contar("select count(*) from cobranca_aluno where aluno_id = ?::uuid", aluno)).isEqualTo(1);
        nadaVazou(url, NOME, transacao);
    }

    @Test
    void valorDiferenteOuLinkCanceladoVaiParaConferirENaoMarcaAInscricao() throws Exception {
        ligarInfinitePay();
        String id = comProposta(null);
        String primeiro = gerarInfinite(id).path("id").asString();
        assertThat(link(primeiro)).as("sem valor combinado, o do plano").containsEntry("valor_centavos", VALOR_DO_PLANO);

        String menor = transacao();
        pagarNaInfinite(primeiro, menor, VALOR_DO_PLANO - 1);
        assertThat(aviso(menor)).isEqualTo("CONFERIR:VALOR_DIFERENTE");
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("AGUARDANDO");

        api.delete("/inscricoes/" + id + "/cobranca-online/" + primeiro, admin, 200);
        JsonNode cancelado = api.delete("/inscricoes/" + id + "/cobranca-online/" + primeiro, admin, 200);
        assertThat(cancelado.path("cobrancaOnline").path("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(cancelado.path("cobrancaOnline").path("urlPagamento").isNull()).isTrue();
        assertThat(eventos(id, "COBRANCA_ONLINE_CANCELADA")).as("cancelar de novo não repete").isEqualTo(1);

        // A InfinitePay não cancela o link lá: pago depois, o dinheiro vai para a conferência.
        String tarde = transacao();
        pagarNaInfinite(primeiro, tarde, VALOR_DO_PLANO);
        assertThat(aviso(tarde)).isEqualTo("CONFERIR:COBRANCA_CANCELADA");
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("AGUARDANDO");
    }

    @Test
    void linkDeInteressadoPagoDepoisDeTrocarAContaVaiParaConferirEmVezDeIgnorado() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerarInfinite(id).path("id").asString();
        long versao = api.get("/financeiro/recebimento-online", admin, 200).path("versao").asLong();
        api.put("/financeiro/recebimento-online", admin, Map.of("infiniteTag", "conta-nova", "versao", versao), 200);
        INFINITE.pagoSoNoHandle("treinador-fake");

        String transacao = transacao();
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);

        assertThat(aviso(transacao)).isEqualTo("CONFERIR:COBRANCA_CANCELADA");
    }

    @Test
    void anonimizarApagaOSlugDoAvisoDoLinkCanceladoEPagoMesmoAssim() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerarInfinite(id).path("id").asString();
        api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, admin, 200);
        String transacao = transacao();
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);
        assertThat(aviso(transacao)).isEqualTo("CONFERIR:COBRANCA_CANCELADA");
        banco.update("update aviso_de_pagamento set slug = 'slug-ficticio' where consultoria_id = ? and transacao = ?",
                consultoria, transacao);
        String aluno = aprovar(id, "COBRAR_DEPOIS", Map.of("planoComercialId", plano), 200).path("alunoId").asString();

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);

        assertThat(banco.queryForObject("select slug from aviso_de_pagamento where consultoria_id = ? and transacao = ?",
                String.class, consultoria, transacao)).isNull();
    }

    @Test
    void confirmarAMaoEncerrarAprovarOuTrocarAContaDerrubaOLinkAberto() throws Exception {
        ligarInfinitePay();
        String manual = comProposta(VALOR_COMBINADO);
        String primeiro = gerarInfinite(manual).path("id").asString();
        alterarPagamento(manual, "CONFIRMADO_MANUAL", 200);
        assertThat(link(primeiro)).containsEntry("situacao", "CANCELADA");

        String encerrada = comProposta(VALOR_COMBINADO);
        String segundo = gerarInfinite(encerrada).path("id").asString();
        encerrar(encerrada);
        assertThat(link(segundo)).containsEntry("situacao", "CANCELADA");
        assertThat(gerar(encerrada, Map.of(), 409).path("codigo").asString()).isEqualTo("INSCRICAO_ENCERRADA");

        String aprovada = comProposta(VALOR_COMBINADO);
        String terceiro = gerarInfinite(aprovada).path("id").asString();
        aprovar(aprovada, "COBRAR_DEPOIS", Map.of("planoComercialId", plano), 200);
        assertThat(link(terceiro)).containsEntry("situacao", "CANCELADA");

        String daContaAntiga = gerarInfinite(comProposta(VALOR_COMBINADO)).path("id").asString();
        api.delete("/financeiro/recebimento-online", admin, 204);
        assertThat(link(daContaAntiga)).containsEntry("situacao", "CANCELADA");
    }

    @Test
    void linkEstornadoAntesDoAceiteNaoViraMensalidadePaga() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerarInfinite(id).path("id").asString();
        String transacao = transacao();
        pagarNaInfinite(cobranca, transacao, VALOR_COMBINADO);
        estornarNaInfinite(cobranca, transacao);
        assertThat(aviso(transacao)).isEqualTo("CONFERIR:ESTORNO_INFORMADO");
        naoAprovaEstornado(id, cobranca);

        // Dar como conferido não devolve o direito, nem a limpeza dos avisos velhos.
        String avisoId = banco.queryForObject("select id::text from aviso_de_pagamento where consultoria_id = ? and transacao = ?",
                String.class, consultoria, transacao);
        api.post("/financeiro/conferencias/" + avisoId + "/conferido", admin, Map.of(), 204);
        banco.update("update aviso_de_pagamento set recebido_em = now() - interval '400 days' where id = ?::uuid", avisoId);
        avisos.limpar(180);
        assertThat(aviso(transacao)).startsWith("CONFERIDO");
        naoAprovaEstornado(id, cobranca);
    }

    private void naoAprovaEstornado(String id, String cobranca) throws Exception {
        long antes = alunos();
        assertThat(aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", plano), 409).path("codigo").asString())
                .isEqualTo("PAGAMENTO_ESTORNADO");
        assertThat(alunos()).isEqualTo(antes);
        assertThat(contar("select count(*) from cobranca_aluno where consultoria_id = ?", consultoria)).isZero();
        assertThat(link(cobranca).get("cobranca_aluno_id")).isNull();
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("PAGO_ONLINE");
    }

    @Test
    void mudarPlanoOuValorDaPropostaDerrubaOLinkMasCondicaoNao() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerarInfinite(id).path("id").asString();
        proposta(id, plano, null, VALOR_COMBINADO, "Condição fictícia");
        assertThat(link(cobranca)).containsEntry("situacao", "ABERTA");
        assertThat(detalhe(id).path("proposta").path("condicoes").asString()).isEqualTo("Condição fictícia");

        proposta(id, plano, null, VALOR_COMBINADO + 100, null);
        assertThat(link(cobranca)).containsEntry("situacao", "CANCELADA");
        assertThat(eventos(id, "COBRANCA_ONLINE_CANCELADA")).isEqualTo(1);

        String outro = gerarInfinite(id).path("id").asString();
        proposta(id, null, "Plano à mão fictício", VALOR_COMBINADO + 100, null);
        assertThat(link(outro)).as("só o plano mudou").containsEntry("situacao", "CANCELADA");
    }

    @Test
    void precoDoPlanoQueMudouNoFinanceiroDerrubaOLinkAoSalvarAProposta() throws Exception {
        ligarInfinitePay();
        String id = comProposta(null);
        String cobranca = gerarInfinite(id).path("id").asString();
        proposta(id, plano, null, null, null);
        assertThat(link(cobranca)).as("o mesmo preço").containsEntry("situacao", "ABERTA");

        banco.update("update plano_comercial set valor_centavos = valor_centavos + 100 where id = ?::uuid", plano);
        proposta(id, plano, null, null, null);
        assertThat(link(cobranca)).containsEntry("situacao", "CANCELADA");
        assertThat(eventos(id, "COBRANCA_ONLINE_CANCELADA")).isEqualTo(1);
        String novo = gerarInfinite(id).path("id").asString();
        assertThat(link(novo)).containsEntry("valor_centavos", VALOR_DO_PLANO + 100);
    }

    @Test
    void gravarOLinkEsperaATrocaDaContaENaoGravaComAAntiga() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        // A troca da conta começou e ainda não terminou quando o link vai ser gravado: sem a trava, ele leria a conta antiga.
        CountDownLatch trocando = new CountDownLatch(1);
        AtomicReference<CompletableFuture<Void>> troca = new AtomicReference<>();
        INFINITE.aoReceberLink(() -> {
            troca.set(CompletableFuture.runAsync(() -> new TransactionTemplate(transacoes).executeWithoutResult(st -> {
                banco.update("update credencial_pagamento set conta = 'outra-fake', versao = versao + 1 where consultoria_id = ?",
                        consultoria);
                trocando.countDown();
                LockSupport.parkNanos(Duration.ofMillis(1500).toNanos());
            })));
            try {
                trocando.await(10, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        assertThat(gerar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        troca.get().get(10, TimeUnit.SECONDS);
        assertThat(contar("select count(*) from inscricao_cobranca where consultoria_id = ?", consultoria)).isZero();
    }

    @Test
    void emailDeAlunoERecusadoAntesDeGerarOLink() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String aluno = api.post("/alunos", admin, Map.of("nome", "Aluna Fictícia", "email", detalhe(id).path("email").asString()), 200)
                .path("id").asString();
        JsonNode erro = gerar(id, Map.of(), 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("ALUNO_JA_EXISTE");
        assertThat(erro.toString()).contains(aluno);
        assertThat(INFINITE.requisicoes("/links")).isEmpty();
    }

    @Test
    void encerrarQuemPagouOnlineExigeCiencia() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(id).path("id").asString(), transacao(), VALOR_COMBINADO);
        assertThat(encerrar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("PAGAMENTO_ONLINE_RECEBIDO");
        assertThat(encerrar(id, Map.of("cienteDoPagamento", false), 409).path("codigo").asString()).isEqualTo("PAGAMENTO_ONLINE_RECEBIDO");
        encerrar(id, Map.of("cienteDoPagamento", true), 200);
        assertThat(detalhe(id).path("situacao").asString()).isEqualTo("RECUSADA");
    }

    @Test
    void encerrarEmLoteDerrubaOLinkAbertoERecusaQuandoAlguemJaPagou() throws Exception {
        ligarInfinitePay();
        String aberta = comProposta(VALOR_COMBINADO);
        String link = gerarInfinite(aberta).path("id").asString();
        String paga = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(paga).path("id").asString(), transacao(), VALOR_COMBINADO);

        assertThat(api.post("/inscricoes/lote/encerrar", admin, Map.of("ids", List.of(aberta, paga), "situacao", "RECUSADA", "motivo", "PRECO"), 409)
                .path("codigo").asString()).isEqualTo("PAGAMENTO_ONLINE_RECEBIDO");
        assertThat(link(link)).containsEntry("situacao", "ABERTA");

        api.post("/inscricoes/lote/encerrar", admin, Map.of("ids", List.of(aberta), "situacao", "RECUSADA", "motivo", "PRECO"), 200);
        assertThat(link(link)).containsEntry("situacao", "CANCELADA");
    }

    @Test
    void aprovarComOutroPlanoQueNaoODoLinkExigeOMotivoDoValor() throws Exception {
        ligarInfinitePay();
        String outro = api.post("/financeiro/planos", admin, Map.of("nome", "Plano Fictício Maior", "valorCentavos", VALOR_DO_PLANO * 3,
                "periodicidade", "MENSAL"), 200).path("id").asString();
        String id = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(id).path("id").asString(), transacao(), VALOR_COMBINADO);
        aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", outro), 422);
        aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", outro, "motivoValor", "Trocou de plano depois de pagar"), 200);
    }

    @Test
    void aMesmaTransacaoNaoPagaDoisLinks() throws Exception {
        ligarInfinitePay();
        String primeira = comProposta(VALOR_COMBINADO);
        String transacao = transacao();
        pagarNaInfinite(gerarInfinite(primeira).path("id").asString(), transacao, VALOR_COMBINADO);
        // O aviso é único por transação: sem o primeiro (a limpeza o leva), só a regra do link segura a repetição.
        banco.update("delete from aviso_de_pagamento where consultoria_id = ?", consultoria);
        String segunda = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(segunda).path("id").asString(), transacao, VALOR_COMBINADO);
        assertThat(aviso(transacao)).isEqualTo("CONFERIR:COBRANCA_JA_PAGA");
        assertThat(detalhe(segunda).path("pagamento").asString()).isEqualTo("AGUARDANDO");
    }

    @Test
    void recebimentoOnlineDizQuantosLinksSeguemPagaveis() throws Exception {
        ligarInfinitePay();
        gerarInfinite(comProposta(VALOR_COMBINADO));
        String cancelado = comProposta(VALOR_COMBINADO);
        gerarInfinite(cancelado);
        assertThat(api.get("/financeiro/recebimento-online", admin, 200).path("linksDeInteressadosAbertos").asLong()).isEqualTo(2);
        encerrar(cancelado);
        assertThat(api.get("/financeiro/recebimento-online", admin, 200).path("linksDeInteressadosAbertos").asLong()).isEqualTo(1);
    }

    @Test
    void semRecebimentoSemValorOuComVersaoVelhaNaoGeraLink() throws Exception {
        String id = comProposta(VALOR_COMBINADO);
        assertThat(detalhe(id).path("provedoresDoLink")).isEmpty();
        assertThat(gerar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("RECEBIMENTO_ONLINE_NAO_CONFIGURADO");

        ligarInfinitePay();
        assertThat(gerar(inscricao(), Map.of(), 422).path("codigo").asString()).isEqualTo("VALOR_NAO_DEFINIDO");
        assertThat(gerar(id, Map.of("provedor", "ASAAS"), 409).path("codigo").asString()).isEqualTo("RECEBIMENTO_ONLINE_NAO_CONFIGURADO");
        assertThat(gerar(id, Map.of("versao", versao(id) - 1), 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(INFINITE.requisicoes("/links")).isEmpty();

        // Outra aba mudou a inscrição durante a chamada: nada é gravado.
        INFINITE.aoReceberLink(() -> banco.update("update inscricao set versao = versao + 1 where id = ?::uuid", id));
        assertThat(gerar(id, Map.of(), 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(contar("select count(*) from inscricao_cobranca where consultoria_id = ?", consultoria)).isZero();
    }

    @Test
    void retencaoPreservaQuemPagouEApagaQuemSoTeveLink() throws Exception {
        ligarInfinitePay();
        String pagou = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(pagou).path("id").asString(), transacao(), VALOR_COMBINADO);
        String naoPagou = comProposta(VALOR_COMBINADO);
        gerarInfinite(naoPagou);
        String emConferencia = comProposta(VALOR_COMBINADO);
        pagarNaInfinite(gerarInfinite(emConferencia).path("id").asString(), transacao(), VALOR_COMBINADO - 1);
        String recente = comProposta(VALOR_COMBINADO);
        for (String id : List.of(pagou, recente)) {
            proposta(id, plano, null, VALOR_COMBINADO, "Condição fictícia");
            api.post("/inscricoes/" + id + "/notas", admin, Map.of("texto", "Nota fictícia"), 200);
            api.post("/inscricoes/" + id + "/retornos", admin, Map.of("descricao", "Retorno fictício", "data", "2030-01-10"), 200);
            banco.update("update inscricao set objetivo = 'Objetivo fictício', observacao = 'Observação fictícia', respostas = '{}', "
                    + "questionario_versao_id = (select id from questionario_versao where consultoria_id = ? limit 1) where id = ?::uuid",
                    consultoria, id);
        }
        encerrar(pagou, Map.of("cienteDoPagamento", true, "detalhe", "Detalhe fictício"), 200);
        encerrar(naoPagou);
        encerrar(emConferencia);
        encerrar(recente);
        banco.update("update inscricao set ultima_atividade_em = now() - interval '200 days' where consultoria_id = ? "
                + "and id <> ?::uuid", consultoria, recente);

        retencao.limpar(Instant.now().minus(Duration.ofDays(180)));

        assertThat(banco.queryForList("select id::text from inscricao where consultoria_id = ?", String.class, consultoria))
                .containsExactlyInAnyOrder(pagou, emConferencia, recente);
        assertThat(contar("select count(*) from inscricao_cobranca where consultoria_id = ?", consultoria)).isEqualTo(2);
        Map<String, Object> reduzida = banco.queryForMap("select * from inscricao where id = ?::uuid", pagou);
        assertThat(reduzida).containsEntry("nome", NOME).containsEntry("pagamento", "PAGO_ONLINE");
        assertThat(reduzida.get("email")).isNotNull();
        for (String coluna : List.of("respostas", "questionario_versao_id", "objetivo", "observacao", "motivo_detalhe",
                "proposta_condicoes")) {
            assertThat(reduzida.get(coluna)).as(coluna).isNull();
        }
        for (String tabela : List.of("inscricao_nota", "inscricao_retorno")) {
            assertThat(contar("select count(*) from " + tabela + " where inscricao_id = ?::uuid", pagou)).as(tabela).isZero();
            assertThat(contar("select count(*) from " + tabela + " where inscricao_id = ?::uuid", recente)).as(tabela).isEqualTo(1);
        }
        assertThat(banco.queryForList("select tipo || coalesce(':' || replace(detalhe, chr(160), ' '), '') from inscricao_evento "
                + "where inscricao_id = ?::uuid", String.class, pagou)).as("do histórico só sobra o pagamento, com o valor")
                .containsExactlyInAnyOrder("COBRANCA_ONLINE_GERADA:R$ 150,00", "PAGAMENTO_ONLINE_CONFIRMADO:R$ 150,00");
        assertThat(banco.queryForMap("select * from inscricao where id = ?::uuid", recente))
                .containsEntry("objetivo", "Objetivo fictício");
        detalhe(pagou);
    }

    @Test
    void outraConsultoriaRecebe404EQuemNaoMexeNoFinanceiroRecebe403() throws Exception {
        ligarInfinitePay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerarInfinite(id).path("id").asString();
        String outraInscricao = comProposta(VALOR_COMBINADO);
        JsonNode vizinho = api.novoTreinador();
        api.put("/financeiro/recebimento-online", vizinho, Map.of("infiniteTag", "$VIZINHO-FAKE"), 200);

        api.post("/inscricoes/" + id + "/cobranca-online", vizinho, Map.of("versao", versao(id)), 404);
        api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, vizinho, 404);
        api.delete("/inscricoes/" + outraInscricao + "/cobranca-online/" + cobranca, admin, 404);

        // O aviso que chega pela conta do vizinho não paga o link daqui.
        String token = banco.queryForObject("select c.token_aviso from credencial_pagamento c join usuario u on u.consultoria_id = "
                + "c.consultoria_id where u.id = ?::uuid", String.class, vizinho.path("usuario").path("id").asString());
        INFINITE.valorDaConsulta(VALOR_COMBINADO);
        avisarInfinite(token, cobranca, transacao());
        assertThat(link(cobranca)).containsEntry("situacao", "ABERTA");
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("AGUARDANDO");

        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem financeiro " + UUID.randomUUID(), "permissoes",
                List.of("INSCRICAO_LER", "INSCRICAO_ALTERAR")), 200).path("id").asString();
        long versao = versao(id);
        banco.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", perfil, admin.path("usuario").path("id").asString());
        api.post("/inscricoes/" + id + "/cobranca-online", admin, Map.of("versao", versao), 403);
        api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, admin, 403);
        assertThat(detalhe(id).path("provedoresDoLink")).isEmpty();
    }

    // ---- Overtraining Pay (Asaas) ----

    @Test
    void overtrainingPayExigeCpfConfirmaPelaConsultaEVinculaComOLiquido() throws Exception {
        ligarInfinitePay();
        ligarOvertrainingPay();
        contasLocais.gravarDireitos(new DireitosLocais(consultoria, UUID.randomUUID(), 1L, "ATIVA", true, null, null,
                "PRO", "Pro", Map.of(), List.of(), Instant.now(), "TAXA_PLATAFORMA", 1000, 0L, 19900L, null));
        String id = comProposta(VALOR_COMBINADO);
        assertThat(detalhe(id).path("provedoresDoLink")).extracting(JsonNode::asString).containsExactly("ASAAS", "INFINITEPAY");
        assertThat(gerar(id, Map.of(), 422).path("codigo").asString()).isEqualTo("CPF_OBRIGATORIO");

        JsonNode link = gerar(id, Map.of("cpfPagador", CPF_VALIDO), 200).path("cobrancaOnline");
        String cobranca = link.path("id").asString();
        AsaasFalsa.Requisicao pedido = ASAAS.requisicoes("/payments").getLast();
        assertThat(pedido.corpo().path("value").decimalValue()).isEqualByComparingTo("150.00");
        assertThat(pedido.corpo().path("externalReference").asString()).isEqualTo(cobranca);
        String pagamento = (String) link(cobranca).get("referencia_externa");
        assertThat(link.path("urlPagamento").asString()).contains(pagamento);

        // O aviso sozinho não paga: a consulta ao Asaas diz que ainda não entrou.
        avisarAsaas("PAYMENT_RECEIVED", pagamento, cobranca);
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("AGUARDANDO");

        ASAAS.marcarPago(pagamento);
        avisarAsaas("PAYMENT_CONFIRMED", pagamento, cobranca);
        avisarAsaas("PAYMENT_RECEIVED", pagamento, cobranca);
        assertThat(detalhe(id).path("pagamento").asString()).isEqualTo("PAGO_ONLINE");
        assertThat(eventos(id, "PAGAMENTO_ONLINE_CONFIRMADO")).isEqualTo(1);

        String aluno = aprovar(id, "PAGO_AGORA", Map.of("planoComercialId", plano), 200).path("alunoId").asString();
        List<Map<String, Object>> cobrancas = banco.queryForList("select situacao, provedor, id_externo, asaas_cobranca_id, "
                + "valor_liquido_centavos, retencao_centavos from cobranca_aluno where aluno_id = ?::uuid", aluno);
        assertThat(cobrancas).hasSize(1);
        assertThat(cobrancas.getFirst()).containsEntry("situacao", "PAGA").containsEntry("provedor", "ASAAS")
                .containsEntry("id_externo", pagamento).containsEntry("asaas_cobranca_id", pagamento);
        assertThat(cobrancas.getFirst().get("valor_liquido_centavos")).isNotNull()
                .isEqualTo(link(cobranca).get("valor_liquido_centavos"));
        // A retenção do link (10% de R$ 150,00) acompanha a cobrança que nasceu dele.
        assertThat(cobrancas.getFirst().get("retencao_centavos")).isEqualTo(1500L)
                .isEqualTo(link(cobranca).get("retencao_centavos"));

        // Estornado no Asaas depois do aceite: conferência, sem desfazer nada sozinho.
        ASAAS.marcarStatus(pagamento, "REFUNDED");
        avisarAsaas("PAYMENT_REFUNDED", pagamento, cobranca);
        assertThat(aviso(pagamento)).isEqualTo("CONFERIR:ESTORNO_INFORMADO");
        assertThat(banco.queryForObject("select situacao from cobranca_aluno where aluno_id = ?::uuid", String.class, aluno))
                .isEqualTo("PAGA");
        nadaVazou(CPF_VALIDO, NOME, link.path("urlPagamento").asString());
        assertThat(contar("select count(*) from inscricao_cobranca c where row_to_json(c)::text like ?", "%" + CPF_VALIDO + "%")).isZero();
    }

    @Test
    void overtrainingPayApagaNoAsaasOLinkCanceladoEODescartado() throws Exception {
        ligarOvertrainingPay();
        String id = comProposta(VALOR_COMBINADO);
        ASAAS.aoCriarPagamento(p -> banco.update("update inscricao set versao = versao + 1 where id = ?::uuid", id));
        assertThat(gerar(id, Map.of("cpfPagador", CPF_VALIDO), 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(contar("select count(*) from inscricao_cobranca where consultoria_id = ?", consultoria)).isZero();
        assertThat(exclusoesNoAsaas("")).as("a cobrança órfã sai na hora").isEqualTo(1);

        ASAAS.aoCriarPagamento(p -> { });
        String cobranca = gerar(id, Map.of("cpfPagador", CPF_VALIDO), 200).path("cobrancaOnline").path("id").asString();
        api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, admin, 200);
        cancelamentos.processarPendentes();
        // Só a desta cobrança: a fila é de todas as consultorias e pode trazer sobras de outros testes.
        assertThat(exclusoesNoAsaas((String) link(cobranca).get("referencia_externa"))).isEqualTo(1);
    }

    @Test
    void overtrainingPaySoSaiSemLinkAbertoESemExclusaoPendente() throws Exception {
        ligarOvertrainingPay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerar(id, Map.of("cpfPagador", CPF_VALIDO), 200).path("cobrancaOnline").path("id").asString();
        assertThat(api.delete("/financeiro/overtraining-pay", admin, 409).path("codigo").asString())
                .isEqualTo("LINKS_DE_INTERESSADOS_ABERTOS");
        assertThat(link(cobranca)).containsEntry("situacao", "ABERTA");

        api.delete("/inscricoes/" + id + "/cobranca-online/" + cobranca, admin, 200);
        // A exclusão no Asaas ainda está na fila.
        assertThat(api.delete("/financeiro/overtraining-pay", admin, 409).path("codigo").asString())
                .isEqualTo("CANCELAMENTO_EM_ANDAMENTO");

        cancelamentos.processarPendentes();
        api.delete("/financeiro/overtraining-pay", admin, 204);
    }

    @Test
    void overtrainingPayEstornadoAntesDoAceiteNaoAprova() throws Exception {
        ligarOvertrainingPay();
        String id = comProposta(VALOR_COMBINADO);
        String cobranca = gerar(id, Map.of("cpfPagador", CPF_VALIDO), 200).path("cobrancaOnline").path("id").asString();
        String pagamento = (String) link(cobranca).get("referencia_externa");
        ASAAS.marcarPago(pagamento);
        avisarAsaas("PAYMENT_RECEIVED", pagamento, cobranca);
        ASAAS.marcarStatus(pagamento, "REFUNDED");
        avisarAsaas("PAYMENT_REFUNDED", pagamento, cobranca);
        naoAprovaEstornado(id, cobranca);
    }
}
