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
 * Trocar o plano comercial da contratação sem encerrar ({@code POST /contratacoes/{id}/trocar-plano} e a prévia): o que é
 * refeito, cancelado, criado e mantido, a prévia que não grava, paga intacta, mudança de periodicidade sem buraco, recusas,
 * isolamento, permissão, repetição e corridas. Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class TrocaDePlanoIntegrationTest extends AbstractIntegrationTest {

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

    private JsonNode plano(String periodicidade, long valor, boolean treino, boolean dieta) throws Exception {
        return api.post("/financeiro/planos", admin, Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", valor,
                "periodicidade", periodicidade, "incluiTreino", treino, "incluiDieta", dieta), 200);
    }

    private JsonNode contratar(UUID aluno, JsonNode plano) throws Exception {
        return api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
    }

    private UUID aluno() throws Exception {
        return api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
    }

    private void rodarRotina(UUID aluno, LocalDate dia) {
        rotina.rodarNa(jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString()), dia);
    }

    /** A cobrança do ciclo em curso (competência de hoje, vence hoje) e a do mês seguinte, as duas abertas e sem vencer. */
    private JsonNode comDuasAbertas(UUID aluno, JsonNode plano) throws Exception {
        JsonNode contratacao = contratar(aluno, plano);
        rodarRotina(aluno, hoje.plusMonths(1));
        assertThat(cobrancas(aluno)).hasSize(2);
        return contratacao;
    }

    private List<JsonNode> cobrancas(UUID aluno) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/alunos/" + aluno + "/cobrancas", admin, 200).forEach(lista::add);
        lista.sort((a, b) -> a.get("competencia").asString().compareTo(b.get("competencia").asString()));
        return lista;
    }

    private Map<String, Object> troca(JsonNode plano, String efeito, JsonNode contratacao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("planoComercialId", plano.get("id").asString());
        corpo.put("efeito", efeito);
        corpo.put("versao", contratacao.get("versao").asLong());
        return corpo;
    }

    private static String caminho(JsonNode contratacao) {
        return "/contratacoes/" + contratacao.get("id").asString() + "/trocar-plano";
    }

    private JsonNode trocar(JsonNode contratacao, Map<String, Object> corpo, int esperado) throws Exception {
        return api.post(caminho(contratacao), admin, corpo, esperado);
    }

    private JsonNode previa(JsonNode contratacao, Map<String, Object> corpo, int esperado) throws Exception {
        return api.post(caminho(contratacao) + "/previa", admin, corpo, esperado);
    }

    private static String codigo(JsonNode erro) {
        return erro.path("codigo").asString();
    }

    private static long quantas(JsonNode resposta, String acao) {
        long n = 0;
        for (JsonNode c : resposta.get("cobrancas")) {
            if (c.get("acao").asString().equals(acao)) {
                n++;
            }
        }
        return n;
    }

    private int contar(String sql, String id) {
        Integer n = jdbc.queryForObject(sql, Integer.class, id);
        return n == null ? 0 : n;
    }

    private int auditorias(JsonNode contratacao) {
        return contar("select count(*) from auditoria where acao = 'CONTRATACAO_PLANO_TROCADO' and entidade_id = ?::uuid",
                contratacao.get("id").asString());
    }

    private String periodicidade(JsonNode contratacao) {
        return jdbc.queryForObject("select periodicidade from contratacao_aluno where id = ?::uuid", String.class,
                contratacao.get("id").asString());
    }

    private Map<String, Object> baixa(JsonNode cobranca) {
        return Map.of("data", hoje.toString(), "forma", "PIX_DIRETO", "versao", cobranca.get("versao").asLong());
    }

    private void baixar(JsonNode cobranca) throws Exception {
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", admin, baixa(cobranca), 200);
    }

    // ---- caminho feliz ----

    @Test
    void imediatoRefazAsDuasAbertasTrocaOPlanoAplicadoEAudita() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_001, true, false));
        JsonNode completo = plano("MENSAL", 19_999, true, true);
        // Link do provedor da cobrança em aberto: tem de sair com a troca.
        jdbc.update("update cobranca_aluno set link_url = 'https://pagar.exemplo.invalid/x', link_valor_centavos = 10001 "
                + "where aluno_id = ?::uuid", aluno.toString());

        JsonNode resposta = trocar(contratacao, troca(completo, "IMEDIATO", contratacao), 200);

        assertThat(quantas(resposta, "REFEITA")).isEqualTo(2);
        assertThat(resposta.get("antes").get("valorCentavos").asLong()).isEqualTo(10_001);
        assertThat(resposta.get("antes").get("incluiDieta").asBoolean()).isFalse();
        assertThat(resposta.get("depois").get("valorCentavos").asLong()).isEqualTo(19_999);
        assertThat(resposta.get("depois").get("incluiDieta").asBoolean()).isTrue();
        JsonNode primeira = resposta.get("cobrancas").get(0);
        assertThat(primeira.get("valorAntesCentavos").asLong()).isEqualTo(10_001);
        assertThat(primeira.get("valorDepoisCentavos").asLong()).isEqualTo(19_999);
        assertThat(primeira.get("pagamentoGeradoDeixaDeValer").asBoolean()).isTrue();
        assertThat(resposta.get("contratacao").get("planoComercialId").asString()).isEqualTo(completo.get("id").asString());
        assertThat(resposta.get("contratacao").get("versao").asLong()).isGreaterThan(contratacao.get("versao").asLong());
        assertThat(cobrancas(aluno)).allSatisfy(c -> assertThat(c.get("valorCentavos").asLong()).isEqualTo(19_999));
        assertThat(contar("select count(*) from cobranca_aluno where aluno_id = ?::uuid and link_url is not null",
                aluno.toString())).isZero();
        assertThat(api.get("/alunos/" + aluno, admin, 200).get("planosAtivos").get("incluiDieta").asBoolean()).isTrue();
        assertThat(auditorias(contratacao)).isEqualTo(1);
    }

    @Test
    void aPreviaNaoGravaNadaEBateComATroca() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode trimestral = plano("TRIMESTRAL", 30_000, true, true);
        String segunda = cobrancas(aluno).get(1).get("id").asString();
        jdbc.update("update cobranca_aluno set asaas_cobranca_id = ? where id = ?::uuid", "pay_ficticia_" + segunda, segunda);
        List<JsonNode> antes = cobrancas(aluno);
        String fila = "select count(*) from cancelamento_asaas_pendente where cobranca_id = ?::uuid";

        JsonNode previa = previa(contratacao, troca(trimestral, "IMEDIATO", contratacao), 200);

        assertThat(previa.get("contratacao").isNull()).isTrue();
        assertThat(cobrancas(aluno)).isEqualTo(antes);
        assertThat(periodicidade(contratacao)).isEqualTo("MENSAL");
        assertThat(contar("select versao from contratacao_aluno where id = ?::uuid", contratacao.get("id").asString()))
                .isEqualTo(contratacao.get("versao").asInt());
        assertThat(contar(fila, segunda)).isZero();
        assertThat(auditorias(contratacao)).isZero();

        JsonNode feita = trocar(contratacao, troca(trimestral, "IMEDIATO", contratacao), 200);

        assertThat(feita.get("cobrancas")).isEqualTo(previa.get("cobrancas"));
        assertThat(feita.get("antes")).isEqualTo(previa.get("antes"));
        assertThat(feita.get("depois")).isEqualTo(previa.get("depois"));
        assertThat(quantas(feita, "REFEITA")).isEqualTo(1);
        assertThat(quantas(feita, "CANCELADA")).isEqualTo(1);
        // A cobrança do Overtraining Pay que ficou com valor velho vai para a fila de cancelamento.
        assertThat(contar(fila, segunda)).isEqualTo(1);
    }

    @Test
    void oMesmoPedidoDuasVezesNaoDuplica() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("TRIMESTRAL", 30_000, true, true));
        baixar(cobrancas(aluno).get(0));
        Map<String, Object> corpo = troca(plano("MENSAL", 10_000, true, false), "PROXIMO_CICLO", contratacao);

        trocar(contratacao, corpo, 200);
        assertThat(codigo(trocar(contratacao, corpo, 409))).isEqualTo("CONFLITO_EDICAO");

        assertThat(cobrancas(aluno)).hasSize(2);
        assertThat(auditorias(contratacao)).isEqualTo(1);
    }

    @Test
    void proximoCicloDeixaOCicloEmCursoEPassaAsSeguintesParaOPlanoNovo() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));

        JsonNode resposta = trocar(contratacao, troca(plano("MENSAL", 20_000, true, true), "PROXIMO_CICLO", contratacao), 200);

        assertThat(quantas(resposta, "REFEITA")).isEqualTo(1);
        assertThat(resposta.get("cobrancas").get(0).get("acao").asString()).isEqualTo("MANTIDA");
        assertThat(resposta.get("cobrancas").get(0).get("motivo").asString()).isEqualTo("CICLO_EM_CURSO");
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista.get(0).get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(lista.get(1).get("valorCentavos").asLong()).isEqualTo(20_000);
    }

    @Test
    void valorEDiaPropriosExigemMotivoERefazemOVencimento() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        Map<String, Object> corpo = troca(plano("MENSAL", 20_000, true, true), "IMEDIATO", contratacao);
        corpo.put("valorCentavos", 17_501);
        assertThat(codigo(previa(contratacao, corpo, 422))).isEqualTo("CONTRATACAO_INVALIDA");
        corpo.put("motivoValor", "Combinado fictício");
        corpo.put("diaVencimento", 28);

        JsonNode nova = trocar(contratacao, corpo, 200).get("contratacao");

        assertThat(nova.get("valorCentavos").asLong()).isEqualTo(17_501);
        assertThat(nova.get("diaVencimento").asInt()).isEqualTo(28);
        assertThat(cobrancas(aluno)).allSatisfy(c -> {
            assertThat(c.get("valorCentavos").asLong()).isEqualTo(17_501);
            assertThat(LocalDate.parse(c.get("vencimento").asString()).getDayOfMonth()).isEqualTo(28);
        });
    }

    @Test
    void pagaEComDescontoNaoSaoReescritas() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        baixar(cobrancas(aluno).get(0));
        jdbc.update("update cobranca_aluno set valor_centavos = 9000, valor_original_centavos = 10000 where id = ?::uuid",
                cobrancas(aluno).get(1).get("id").asString());

        JsonNode resposta = trocar(contratacao, troca(plano("MENSAL", 20_000, true, true), "IMEDIATO", contratacao), 200);

        assertThat(resposta.get("cobrancas")).hasSize(1);
        assertThat(resposta.get("cobrancas").get(0).get("motivo").asString()).isEqualTo("COM_DESCONTO");
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista.get(0).get("situacao").asString()).isEqualTo("PAGA");
        assertThat(lista.get(0).get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(lista.get(1).get("valorCentavos").asLong()).isEqualTo(9_000);
    }

    @Test
    void mudarParaTrimestralRefazAPrimeiraCancelaAForaDaGradeEContinuaSemBuraco() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));

        JsonNode resposta = trocar(contratacao, troca(plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO", contratacao), 200);

        assertThat(quantas(resposta, "REFEITA")).isEqualTo(1);
        assertThat(quantas(resposta, "CANCELADA")).isEqualTo(1);
        assertThat(resposta.get("depois").get("periodicidade").asString()).isEqualTo("TRIMESTRAL");
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista.get(0).get("valorCentavos").asLong()).isEqualTo(30_000);
        assertThat(lista.get(1).get("situacao").asString()).isEqualTo("CANCELADA");
        rodarRotina(aluno, hoje.plusMonths(3));
        List<JsonNode> depois = cobrancas(aluno);
        assertThat(depois.get(depois.size() - 1).get("competencia").asString()).isEqualTo(hoje.plusMonths(3).toString());
    }

    @Test
    void mudarParaTrimestralComTudoPagoCriaAPrimeiraDaGradeNovaLogoDepoisDoPeriodoCoberto() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        baixar(cobrancas(aluno).get(0));
        baixar(cobrancas(aluno).get(1));

        JsonNode resposta = trocar(contratacao, troca(plano("TRIMESTRAL", 30_000, true, true), "PROXIMO_CICLO", contratacao), 200);

        assertThat(quantas(resposta, "CRIADA")).isEqualTo(1);
        assertThat(resposta.get("cobrancas").get(0).get("cobrancaId").isNull()).isTrue();
        assertThat(resposta.get("cobrancas").get(0).get("valorDepoisCentavos").asLong()).isEqualTo(30_000);
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista).hasSize(3);
        assertThat(lista.get(2).get("competencia").asString()).isEqualTo(hoje.plusMonths(2).toString());
        assertThat(lista.get(2).get("situacao").asString()).isEqualTo("ABERTA");
    }

    @Test
    void periodicidadeNovaComPeriodoAFrentePagoOuComDescontoDa409ENadaEReescrito() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode trimestral = plano("TRIMESTRAL", 30_000, true, true);
        List<JsonNode> antes = cobrancas(aluno);
        String adiantada = antes.get(1).get("id").asString();

        jdbc.update("update cobranca_aluno set valor_original_centavos = 10000 where id = ?::uuid", adiantada);
        assertThat(codigo(previa(contratacao, troca(trimestral, "IMEDIATO", contratacao), 409))).isEqualTo("COBRANCA_COM_DESCONTO");
        jdbc.update("update cobranca_aluno set valor_original_centavos = null where id = ?::uuid", adiantada);
        baixar(antes.get(1));
        assertThat(codigo(trocar(contratacao, troca(trimestral, "IMEDIATO", contratacao), 409)))
                .isEqualTo("CONTRATACAO_COM_COBRANCA_ADIANTADA");

        assertThat(cobrancas(aluno).get(0).get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(periodicidade(contratacao)).isEqualTo("MENSAL");
        assertThat(auditorias(contratacao)).isZero();
        // Mesma periodicidade, com o mês seguinte pago: não há sobreposição e a troca segue.
        trocar(contratacao, troca(plano("MENSAL", 20_000, true, true), "IMEDIATO", contratacao), 200);
    }

    @Test
    void trimestralPagaParaMensalComecaDepoisDoTrimestreEAVigenciaNaoEncolhe() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("TRIMESTRAL", 30_000, true, true));
        baixar(cobrancas(aluno).get(0));

        JsonNode resposta = trocar(contratacao, troca(plano("MENSAL", 10_000, true, false), "PROXIMO_CICLO", contratacao), 200);

        assertThat(resposta.get("contratacao").get("terminoVigencia").asString())
                .isEqualTo(contratacao.get("terminoVigencia").asString());
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista).hasSize(2);
        assertThat(lista.get(1).get("competencia").asString()).isEqualTo(hoje.plusMonths(3).toString());
        assertThat(lista.get(1).get("valorCentavos").asLong()).isEqualTo(10_000);
        rodarRotina(aluno, hoje.plusMonths(4));
        assertThat(cobrancas(aluno).get(2).get("competencia").asString()).isEqualTo(hoje.plusMonths(3).plusMonths(1).toString());
    }

    private void confereAbertasMensais(UUID aluno, long valor, int meses) throws Exception {
        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista).hasSize(meses);
        for (int i = 0; i < meses; i++) {
            assertThat(lista.get(i).get("competencia").asString()).isEqualTo(hoje.plusMonths(i).toString());
            assertThat(lista.get(i).get("situacao").asString()).isEqualTo("ABERTA");
            assertThat(lista.get(i).get("valorCentavos").asLong()).isEqualTo(valor);
        }
    }

    private JsonNode trocarEDevolverContratacao(JsonNode contratacao, JsonNode plano, String efeito) throws Exception {
        return trocar(contratacao, troca(plano, efeito, contratacao), 200).get("contratacao");
    }

    @Test
    void trocarEVoltarNaoDeixaMesSemCobranca() throws Exception {
        UUID aluno = aluno();
        JsonNode mensal = plano("MENSAL", 10_000, true, false);
        JsonNode contratacao = contratar(aluno, mensal);
        JsonNode trimestral = trocarEDevolverContratacao(contratacao, plano("TRIMESTRAL", 30_000, true, true), "PROXIMO_CICLO");

        trocar(trimestral, troca(mensal, "IMEDIATO", trimestral), 200);

        rodarRotina(aluno, hoje.plusMonths(2));
        confereAbertasMensais(aluno, 10_000, 3);
    }

    @Test
    void voltarReabreAQueAPropriaTrocaCancelou() throws Exception {
        UUID aluno = aluno();
        JsonNode mensal = plano("MENSAL", 10_000, true, false);
        JsonNode contratacao = comDuasAbertas(aluno, mensal);
        JsonNode trimestral = trocarEDevolverContratacao(contratacao, plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO");

        JsonNode resposta = trocar(trimestral, troca(mensal, "IMEDIATO", trimestral), 200);

        assertThat(quantas(resposta, "CRIADA")).isEqualTo(1);
        confereAbertasMensais(aluno, 10_000, 2);
        rodarRotina(aluno, hoje.plusMonths(2));
        confereAbertasMensais(aluno, 10_000, 3);
    }

    @Test
    void trimestralParaMensalCriaOsMesesEntreDuasAbertas() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("TRIMESTRAL", 30_000, true, true));
        rodarRotina(aluno, hoje.plusMonths(3));
        assertThat(cobrancas(aluno)).hasSize(2);

        JsonNode resposta = trocar(contratacao, troca(plano("MENSAL", 10_000, true, false), "IMEDIATO", contratacao), 200);

        assertThat(quantas(resposta, "REFEITA")).isEqualTo(2);
        assertThat(quantas(resposta, "CRIADA")).isEqualTo(2);
        assertThat(resposta.get("cobrancas").get(1).get("acao").asString()).as("ordem por competência").isEqualTo("CRIADA");
        confereAbertasMensais(aluno, 10_000, 4);
    }

    @Test
    void comMesCanceladoAMaoAGradeNovaComecaNoMesSeguinteENaoUmPeriodoNovoInteiroDepois() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        baixar(cobrancas(aluno).get(0));
        jdbc.update("update cobranca_aluno set situacao = 'CANCELADA', motivo = 'Combinado fictício' where id = ?::uuid",
                cobrancas(aluno).get(1).get("id").asString());

        trocar(contratacao, troca(plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO", contratacao), 200);

        List<JsonNode> lista = cobrancas(aluno);
        assertThat(lista).hasSize(3);
        assertThat(lista.get(1).get("situacao").asString()).isEqualTo("CANCELADA");
        // Conta pela grade (hoje + 2 meses): encadear mês a mês derivava o dia no fim de mês.
        assertThat(lista.get(2).get("competencia").asString()).isEqualTo(hoje.plusMonths(2).toString());
    }

    // ---- hoje no meio do ciclo ----

    /** Competências em {@code inicio + n meses}. */
    private final LocalDate inicio = hoje.minusDays(9);

    /** Começou há 9 dias e a primeira mensalidade, em aberto, só vence daqui a 10. */
    private JsonNode contratarNoMeio(UUID aluno, JsonNode plano) throws Exception {
        return api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", inicio.toString(), "diaVencimento", hoje.plusDays(10).getDayOfMonth(), "gerarMesesAnteriores", true), 200);
    }

    private void cancelarAMao(JsonNode cobranca) {
        jdbc.update("update cobranca_aluno set situacao = 'CANCELADA', motivo = 'Combinado fictício' where id = ?::uuid",
                cobranca.get("id").asString());
    }

    private List<String> competenciasEValores(UUID aluno) throws Exception {
        return cobrancas(aluno).stream().filter(c -> !c.get("situacao").asString().equals("CANCELADA"))
                .map(c -> c.get("competencia").asString() + "=" + c.get("valorCentavos").asLong()).toList();
    }

    private String em(int meses, long valor) {
        return inicio.plusMonths(meses) + "=" + valor;
    }

    private JsonNode alterar(JsonNode contratacao, long valor, String motivo) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("valorCentavos", valor);
        corpo.put("motivoValor", motivo);
        corpo.put("diaVencimento", hoje.plusDays(11).getDayOfMonth());
        corpo.put("versao", contratacao.get("versao").asLong());
        return api.put("/contratacoes/" + contratacao.get("id").asString(), admin, corpo, 200);
    }

    @Test
    void alterarDepoisDoProximoCicloNaoReescreveAMensalidadeMantida() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode nova = trocarEDevolverContratacao(contratacao, plano("TRIMESTRAL", 27_000, true, true), "PROXIMO_CICLO");

        // Só o dia: a mantida continua com o preço antigo.
        nova = alterar(nova, 27_000, null);
        assertThat(competenciasEValores(aluno)).containsExactly(em(0, 10_000), em(1, 27_000));
        assertThat(LocalDate.parse(cobrancas(aluno).get(0).get("vencimento").asString()).getDayOfMonth())
                .isEqualTo(hoje.plusDays(11).getDayOfMonth());

        alterar(nova, 25_000, "Combinado fictício");
        assertThat(competenciasEValores(aluno)).containsExactly(em(0, 10_000), em(1, 25_000));
    }

    @Test
    void proximoCicloDepoisImediatoNoutroTrimestralNaoPoePrecoDeTrimestreNumMes() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode a = trocarEDevolverContratacao(contratacao, plano("TRIMESTRAL", 27_000, true, true), "PROXIMO_CICLO");
        Map<String, Object> corpo = troca(plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO", a);
        JsonNode previa = previa(a, corpo, 200);

        assertThat(trocar(a, corpo, 200).get("cobrancas")).isEqualTo(previa.get("cobrancas"));

        assertThat(competenciasEValores(aluno)).containsExactly(em(0, 30_000));
        rodarRotina(aluno, hoje.plusMonths(3));
        assertThat(competenciasEValores(aluno)).containsExactly(em(0, 30_000), em(3, 30_000));
    }

    @Test
    void proximoCicloDepoisImediatoNoutroMensalNaoCobraUmMesPeloTrimestre() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("TRIMESTRAL", 30_000, true, true));
        JsonNode a = trocarEDevolverContratacao(contratacao, plano("MENSAL", 10_000, true, false), "PROXIMO_CICLO");
        Map<String, Object> corpo = troca(plano("MENSAL", 12_000, true, false), "IMEDIATO", a);
        JsonNode previa = previa(a, corpo, 200);

        assertThat(trocar(a, corpo, 200).get("cobrancas")).isEqualTo(previa.get("cobrancas"));

        assertThat(competenciasEValores(aluno))
                .containsExactly(em(0, 12_000), em(1, 12_000), em(2, 12_000), em(3, 12_000));
        rodarRotina(aluno, hoje.plusMonths(3));
        assertThat(competenciasEValores(aluno))
                .containsExactly(em(0, 12_000), em(1, 12_000), em(2, 12_000), em(3, 12_000));
    }

    @Test
    void mesCanceladoAMaoNaoVoltaASerCobradoNaGradeNova() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("MENSAL", 10_000, true, false));
        cancelarAMao(cobrancas(aluno).get(0));

        trocar(contratacao, troca(plano("TRIMESTRAL", 30_000, true, true), "PROXIMO_CICLO", contratacao), 200);

        assertThat(competenciasEValores(aluno)).containsExactly(em(1, 30_000));
    }

    @Test
    void estornadaNaoAdiaAGradeNova() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("TRIMESTRAL", 30_000, true, true));
        baixar(cobrancas(aluno).get(0));
        jdbc.update("update cobranca_aluno set situacao = 'ESTORNADA' where id = ?::uuid",
                cobrancas(aluno).get(0).get("id").asString());

        trocar(contratacao, troca(plano("MENSAL", 10_000, true, false), "IMEDIATO", contratacao), 200);

        assertThat(cobrancas(aluno)).extracting(c -> c.get("competencia").asString())
                .containsExactly(inicio.toString(), hoje.toString());
    }

    /** A estornada ocupa a data (índice único), não o período: a grade nova não anda um ano por causa dela. */
    @Test
    void estornadaNaVagaDeHojeSoDeslocaUmDia() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("ANUAL", 120_000, true, true));
        baixar(cobrancas(aluno).get(0));
        jdbc.update("update cobranca_aluno set situacao = 'ESTORNADA' where id = ?::uuid",
                cobrancas(aluno).get(0).get("id").asString());

        trocar(contratacao, troca(plano("MENSAL", 10_000, true, false), "IMEDIATO", contratacao), 200);

        assertThat(cobrancas(aluno)).extracting(c -> c.get("competencia").asString())
                .containsExactly(hoje.toString(), hoje.plusDays(1).toString());
    }

    @Test
    void anualPagoComANovaCanceladaNaoECobradoDeNovoNaTrocaSeguinte() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("ANUAL", 120_000, true, true));
        baixar(cobrancas(aluno).get(0));
        JsonNode mensal = trocarEDevolverContratacao(contratacao, plano("MENSAL", 10_000, true, false), "PROXIMO_CICLO");
        cancelarAMao(cobrancas(aluno).get(1));

        trocar(mensal, troca(plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO", mensal), 200);

        assertThat(competenciasEValores(aluno)).containsExactly(em(0, 120_000), em(13, 30_000));
    }

    @Test
    void pausarERetomarDepoisDeEncurtarOPlanoNaoEncolheOAnoPago() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarNoMeio(aluno, plano("ANUAL", 120_000, true, true));
        baixar(cobrancas(aluno).get(0));
        JsonNode mensal = trocarEDevolverContratacao(contratacao, plano("MENSAL", 10_000, true, false), "PROXIMO_CICLO");
        cancelarAMao(cobrancas(aluno).get(1));
        String id = "/contratacoes/" + mensal.get("id").asString();
        JsonNode pausada = api.post(id + "/pausar", admin, Map.of("versao", mensal.get("versao").asLong()), 200);

        JsonNode retomada = api.post(id + "/retomar", admin, Map.of("versao", pausada.get("versao").asLong()), 200);

        assertThat(retomada.get("terminoVigencia").asString()).isEqualTo(contratacao.get("terminoVigencia").asString());
    }

    // ---- recusas, isolamento e permissão ----

    @Test
    void recusasComCodigo() throws Exception {
        UUID aluno = aluno();
        JsonNode atual = plano("MENSAL", 10_000, true, false);
        JsonNode contratacao = contratar(aluno, atual);
        JsonNode outro = plano("MENSAL", 20_000, true, true);

        assertThat(codigo(trocar(contratacao, troca(atual, "IMEDIATO", contratacao), 409))).isEqualTo("PLANO_JA_CONTRATADO");
        assertThat(codigo(trocar(contratacao, troca(plano("PARCELA_UNICA", 5_000, true, false), "IMEDIATO", contratacao), 409)))
                .isEqualTo("PLANO_NAO_RECORRENTE");
        JsonNode arquivado = plano("MENSAL", 9_000, true, false);
        api.post("/financeiro/planos/" + arquivado.get("id").asString() + "/arquivar", admin,
                Map.of("versao", arquivado.get("versao").asLong()), 200);
        assertThat(codigo(trocar(contratacao, troca(arquivado, "IMEDIATO", contratacao), 409))).isEqualTo("PLANO_COMERCIAL_ARQUIVADO");
        Map<String, Object> inexistente = troca(outro, "IMEDIATO", contratacao);
        inexistente.put("planoComercialId", UUID.randomUUID().toString());
        trocar(contratacao, inexistente, 404);
        Map<String, Object> semEfeito = troca(outro, "IMEDIATO", contratacao);
        semEfeito.remove("efeito");
        trocar(contratacao, semEfeito, 400);

        JsonNode pausada = api.post("/contratacoes/" + contratacao.get("id").asString() + "/pausar", admin,
                Map.of("versao", contratacao.get("versao").asLong()), 200);
        assertThat(codigo(trocar(pausada, troca(outro, "IMEDIATO", pausada), 409))).isEqualTo("CONTRATACAO_NAO_ATIVA");

        JsonNode unica = contratar(aluno(), plano("PARCELA_UNICA", 5_000, true, false));
        assertThat(codigo(trocar(unica, troca(outro, "IMEDIATO", unica), 409))).isEqualTo("CONTRATACAO_NAO_RECORRENTE");
        var contrato = new ContratoDeTeste(api, admin);
        JsonNode fechado = contrato.contratar(contrato.aluno(),
                ContratoDeTeste.corpo(contrato.plano("TRIMESTRAL"), "SALDO_ABERTO", 10_000L, null, null), 200);
        assertThat(codigo(trocar(fechado, troca(outro, "IMEDIATO", fechado), 409))).isEqualTo("CONTRATO_FECHADO_NAO_ALTERA");
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void outraConsultoriaOuAlunoDeOutroResponsavelDa404ESemPermissaoDa403() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratar(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode outro = plano("MENSAL", 20_000, true, true);
        JsonNode estranho = api.novoTreinador();
        JsonNode planoDele = api.post("/financeiro/planos", estranho,
                Map.of("nome", "Dele " + UUID.randomUUID(), "valorCentavos", 1_000, "periodicidade", "MENSAL"), 200);
        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        JsonNode soOsProprios = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER", "FINANCEIRO_ALTERAR"), true);

        for (String rota : List.of(caminho(contratacao), caminho(contratacao) + "/previa")) {
            api.post(rota, estranho, troca(planoDele, "IMEDIATO", contratacao), 404);
            // Plano de outra consultoria numa contratação própria também é "não encontrado".
            api.post(rota, admin, troca(planoDele, "IMEDIATO", contratacao), 404);
            api.post(rota, soOsProprios, troca(outro, "IMEDIATO", contratacao), 404);
            api.post(rota, leitor, troca(outro, "IMEDIATO", contratacao), 403);
        }
        assertThat(cobrancas(aluno).get(0).get("valorCentavos").asLong()).isEqualTo(10_000);
    }

    // ---- concorrência ----

    private int disparar(String caminho, Map<String, Object> corpo) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.post(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo)))
                .andReturn().getResponse().getStatus();
    }

    private List<Integer> aoMesmoTempo(String caminhoA, Map<String, Object> a, String caminhoB, Map<String, Object> b)
            throws Exception {
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> fa = pool.submit(() -> { largada.await(); return disparar(caminhoA, a); });
            Future<Integer> fb = pool.submit(() -> { largada.await(); return disparar(caminhoB, b); });
            largada.countDown();
            return List.of(fa.get(), fb.get());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void duasTrocasSimultaneasDeixamUmaSo() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        Map<String, Object> corpo = troca(plano("TRIMESTRAL", 30_000, true, true), "IMEDIATO", contratacao);

        assertThat(aoMesmoTempo(caminho(contratacao), corpo, caminho(contratacao), corpo)).containsExactlyInAnyOrder(200, 409);

        assertThat(auditorias(contratacao)).isEqualTo(1);
        assertThat(cobrancas(aluno)).hasSize(2);
    }

    @Test
    void trocaContraBaixaNuncaReescreveACobrancaPaga() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = comDuasAbertas(aluno, plano("MENSAL", 10_000, true, false));
        JsonNode corrente = cobrancas(aluno).get(0);

        List<Integer> status = aoMesmoTempo(caminho(contratacao),
                troca(plano("MENSAL", 20_000, true, true), "IMEDIATO", contratacao),
                "/cobrancas/" + corrente.get("id").asString() + "/baixa-manual", baixa(corrente));

        assertThat(status.get(0)).isEqualTo(200);
        // Baixa primeiro (200): paga no valor velho. Troca primeiro: a baixa vê a versão nova e recebe 409.
        assertThat(status.get(1)).isIn(200, 409);
        JsonNode depois = cobrancas(aluno).get(0);
        assertThat(depois.get("situacao").asString()).isEqualTo(status.get(1) == 200 ? "PAGA" : "ABERTA");
        assertThat(depois.get("valorCentavos").asLong()).isEqualTo(status.get(1) == 200 ? 10_000 : 20_000);
        assertThat(cobrancas(aluno).get(1).get("valorCentavos").asLong()).isEqualTo(20_000);
    }
}
