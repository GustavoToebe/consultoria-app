package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * Resultado do mês por categoria: fecha com o extrato, compara com o mês anterior, sai em CSV sem fórmula, com permissão,
 * isolamento e limite. Dados fictícios.
 */
@AutoConfigureMockMvc
class ResultadoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private final YearMonth mes = YearMonth.from(hoje);
    private final LocalDate noMesAnterior = mes.minusMonths(1).atDay(10);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void fechaComOExtratoEComparaComOMesAnterior() throws Exception {
        String banco = conta("Banco fictício");
        String online = cobranca("Joana Fictícia");
        api.post("/cobrancas/" + online + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "contaId", banco, "versao", 0), 200);
        jdbc.update("update cobranca_aluno set provedor = 'ASAAS', valor_liquido_centavos = 9801, retencao_centavos = 200 "
                + "where id = ?::uuid", online);
        lancar("Venda fictícia", "ENTRADA", 3_000, hoje, null);
        lancar("Anúncio fictício", "SAIDA", 700, hoje, "Marketing");
        lancar("Solto fictício", "SAIDA", 40, hoje, null);
        lancar("Retirada do mês", "SAIDA", 500, hoje, "Retirada");
        lancar("Aluguel passado", "SAIDA", 900, noMesAnterior, "Aluguel");
        lancar("Anúncio passado", "SAIDA", 1_000, noMesAnterior, "Marketing");
        Map<String, Object> aPagar = corpo("A pagar fictícia", "SAIDA", 5_555, hoje.plusDays(2), null);
        aPagar.put("situacao", "A_PAGAR");
        api.post("/financeiro/lancamentos", admin, aPagar, 200);
        api.post("/financeiro/transferencias", admin, Map.of("pedidoId", UUID.randomUUID(), "origemId", banco,
                "destinoId", conta("Em mãos"), "valorCentavos", 4_000, "data", hoje.toString()), 200);

        JsonNode r = api.get("/financeiro/resultado", admin, 200);
        assertThat(r.get("mes").asString()).isEqualTo(mes.toString());
        assertThat(r.get("parcial").asBoolean()).isTrue();
        long taxa = 10_000 - (9_801 - 200);
        long receitas = 10_000 + 3_000;
        long despesas = 700 + 40 + taxa;
        assertThat(totais(r.get("totais"))).isEqualTo(receitas + "/" + despesas + "/" + (receitas - despesas) + "/500");
        assertThat(totais(r.get("totaisAnteriores"))).isEqualTo("0/1900/-1900/0");
        // Resultado menos retirada = o que o extrato do mesmo período diz.
        JsonNode extrato = api.get("/financeiro/extrato?de=" + mes.atDay(1) + "&ate=" + hoje, admin, 200);
        assertThat(extrato.get("diferencaCentavos").asLong()).isEqualTo(receitas - despesas - 500);
        // Entrou e saiu, no mês inteiro (o recorte que o Extrato abre) e no anterior; a categoria também fecha.
        fecha(r.get("totais"), mes);
        fecha(r.get("totaisAnteriores"), mes.minusMonths(1));
        String marketing = r.get("categorias").valueStream()
                .filter(c -> !c.get("categoria").isNull() && "Marketing".equals(c.get("categoria").asString()))
                .findFirst().orElseThrow().get("categoriaId").asString();
        assertThat(api.get("/financeiro/extrato?de=" + mes.atDay(1) + "&ate=" + mes.atEndOfMonth() + "&categoria=" + marketing,
                admin, 200).get("saiuCentavos").asLong()).isEqualTo(700);

        // O CSV do extrato leva as mesmas linhas, sem o nome do aluno.
        String csv = mvc.perform(get("/financeiro/exportacao/extrato?de=" + mes.atDay(1) + "&ate=" + mes.atEndOfMonth())
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith("\uFEFFdata;tipo;categoria;descricao;conta;valor;historico_financeiro_parcial\r\n")
                .contains(";TRANSFERENCIA;;;Banco fictício para Em mãos;40,00;false\r\n")
                .contains(";SAIDA;Marketing;Anúncio fictício;Sem conta;7,00;false\r\n")
                .doesNotContain("Joana");
        assertThat(csv.lines().count()).isEqualTo(1 + api.get("/financeiro/extrato?de=" + mes.atDay(1) + "&ate="
                + mes.atEndOfMonth(), admin, 200).get("total").asLong());

        assertThat(linha(r, "Marketing")).isEqualTo("DESPESA 700/1000");
        assertThat(linha(r, "Aluguel")).isEqualTo("DESPESA 0/900");
        assertThat(linha(r, "Taxas")).isEqualTo("DESPESA " + taxa + "/0");
        assertThat(linha(r, "Retirada")).isEqualTo("RETIRADA 500/0");
        assertThat(linha(r, "Consultoria")).isEqualTo("RECEITA 10000/0");
        assertThat(r.get("categorias").valueStream().filter(c -> c.get("categoria").isNull())
                .map(c -> c.get("grupo").asString() + " " + c.get("valorCentavos").asLong()))
                .containsExactlyInAnyOrder("RECEITA 3000", "DESPESA 40");
        assertThat(r.get("categorias")).hasSize(7);

        JsonNode passado = api.get("/financeiro/resultado?mes=" + mes.minusMonths(1), admin, 200);
        assertThat(passado.get("parcial").asBoolean()).isFalse();
        assertThat(passado.get("periodo").get("ate").asString()).isEqualTo(mes.minusMonths(1).atEndOfMonth().toString());
        // A consultoria acabou de nascer e não há nada antes: sem dado, não zero.
        assertThat(passado.get("totaisAnteriores").isNull()).isTrue();
        assertThat(passado.get("categorias").get(0).get("anteriorCentavos").isNull()).isTrue();

        // O próprio mês anterior à consultoria e sem nada: nulo também quando é ele o pedido.
        JsonNode antesDeExistir = api.get("/financeiro/resultado?mes=" + mes.minusMonths(2), admin, 200);
        assertThat(antesDeExistir.get("totais").isNull()).isTrue();
        assertThat(antesDeExistir.get("totaisAnteriores").isNull()).isTrue();
        assertThat(antesDeExistir.get("categorias")).isEmpty();

        // "Comparar com": um mês antes do escolhido, nunca ele mesmo nem um depois.
        JsonNode comparado = api.get("/financeiro/resultado?comparar=" + mes.minusMonths(12), admin, 200);
        assertThat(comparado.get("periodoAnterior").get("de").asString()).isEqualTo(mes.minusMonths(12).atDay(1).toString());
        assertThat(comparado.get("totaisAnteriores").isNull()).isTrue();
        api.get("/financeiro/resultado?comparar=" + mes, admin, 400);
        api.get("/financeiro/resultado?comparar=" + mes.plusMonths(1), admin, 400);
        api.get("/financeiro/resultado?comparar=2026-13", admin, 400);

        api.get("/financeiro/resultado?mes=" + mes.plusMonths(1), admin, 400);
        api.get("/financeiro/resultado?mes=2026-13", admin, 400);
        api.get("/financeiro/resultado?mes=-999999999-01", admin, 400);
    }

    @Test
    void csvSemFormulaEComNegativoNumerico() throws Exception {
        api.post("/financeiro/categorias", admin, Map.of("nome", "=1+1", "grupo", "DESPESA"), 200);
        lancar("Segredo fictício", "SAIDA", 1_234, hoje, "=1+1");

        MvcResult resposta = mvc.perform(get("/financeiro/exportacao/resultado?mes=" + mes)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn();

        assertThat(resposta.getResponse().getStatus()).isEqualTo(200);
        assertThat(resposta.getResponse().getHeader(HttpHeaders.CONTENT_DISPOSITION))
                .contains("resultado-" + mes + ".csv");
        String csv = resposta.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith("\uFEFFmes;grupo;categoria;valor;valor_mes_anterior;historico_financeiro_parcial\r\n")
                .contains(mes + ";DESPESA;'=1+1;12,34;;false\r\n")
                .contains(mes + ";TOTAL;Resultado;-12,34;;false\r\n")
                .doesNotContain("Segredo");
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'FINANCEIRO_EXPORTADO' "
                + "and resumo = 'Exportou o resultado do financeiro em CSV.'", Long.class)).isPositive();
    }

    @Test
    void csvDoExtratoParaEmHojeComoATela() throws Exception {
        lancar("Futuro fictício", "SAIDA", 700, hoje, null);
        jdbc.update("update lancamento_financeiro set data = ? where descricao = 'Futuro fictício'", hoje.plusDays(1));

        String csv = mvc.perform(get("/financeiro/exportacao/extrato?de=" + hoje + "&ate=" + hoje.plusDays(5))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8);

        assertThat(csv).startsWith("\uFEFFdata;").doesNotContain("Futuro");
    }

    @Test
    void permissaoIsolamentoELimite() throws Exception {
        lancar("Venda fictícia", "ENTRADA", 3_000, hoje, null);
        String exportacao = "/financeiro/exportacao/resultado";

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/financeiro/resultado", outro, 200).get("categorias")).isEmpty();
        assertThat(totais(api.get("/financeiro/resultado", outro, 200).get("totais"))).isEqualTo("0/0/0/0");

        // Não traz nome de aluno: basta ler o financeiro (que já depende de ler alunos).
        api.get("/financeiro/resultado", membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false), 200);
        for (JsonNode quem : List.of(membro(Set.of("ALUNO_LER"), false),
                membro(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR", "ALUNO_LER"), true))) {
            api.get("/financeiro/resultado", quem, 403);
            api.get(exportacao, quem, 403);
            api.get("/financeiro/exportacao/extrato?de=" + hoje + "&ate=" + hoje, quem, 403);
        }
        // De outra consultoria não vem linha alguma.
        assertThat(mvc.perform(get("/financeiro/exportacao/extrato?de=" + hoje + "&ate=" + hoje)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(outro))).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8).lines().count()).isEqualTo(1);

        for (int i = 0; i < 30; i++) {
            assertThat(baixarCsv(exportacao, outro)).isEqualTo(200);
        }
        assertThat(baixarCsv(exportacao, outro)).isEqualTo(429);
    }

    /** Receitas = o que entrou; despesas e retirada = o que saiu. */
    private void fecha(JsonNode totais, YearMonth doMes) throws Exception {
        JsonNode extrato = api.get("/financeiro/extrato?de=" + doMes.atDay(1) + "&ate=" + doMes.atEndOfMonth(), admin, 200);
        assertThat(extrato.get("entrouCentavos").asLong()).isEqualTo(totais.get("receitasCentavos").asLong());
        assertThat(extrato.get("saiuCentavos").asLong())
                .isEqualTo(totais.get("despesasCentavos").asLong() + totais.get("retiradasCentavos").asLong());
    }

    /** O corpo é CSV: fora do {@code ApiDeTeste}, que lê JSON. */
    private int baixarCsv(String caminho, JsonNode quem) throws Exception {
        return mvc.perform(get(caminho).header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(quem))).andReturn()
                .getResponse().getStatus();
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String totais(JsonNode t) {
        return t.get("receitasCentavos").asLong() + "/" + t.get("despesasCentavos").asLong() + "/"
                + t.get("resultadoCentavos").asLong() + "/" + t.get("retiradasCentavos").asLong();
    }

    private static String linha(JsonNode resultado, String categoria) {
        JsonNode c = resultado.get("categorias").valueStream()
                .filter(x -> !x.get("categoria").isNull() && categoria.equals(x.get("categoria").asString()))
                .findFirst().orElseThrow();
        return c.get("grupo").asString() + " " + c.get("valorCentavos").asLong() + "/" + c.get("anteriorCentavos").asLong();
    }

    private String conta(String nome) throws Exception {
        return api.post("/financeiro/contas", admin, Map.of("nome", nome, "tipo", "BANCO", "saldoInicialCentavos", 0,
                "dataInicial", hoje.minusYears(1).toString()), 200).get("id").asString();
    }

    private String cobranca(String nomeDoAluno) throws Exception {
        String plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 10_000, "periodicidade", "MENSAL"), 200)
                .get("id").asString();
        UUID aluno = api.criarAluno(admin, nomeDoAluno);
        api.post("/alunos/" + aluno + "/contratacoes", admin,
                Map.of("planoComercialId", plano, "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0).get("id").asString();
    }

    private Map<String, Object> corpo(String descricao, String tipo, long valor, LocalDate data, String categoria) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID());
        corpo.put("data", data.toString());
        corpo.put("descricao", descricao);
        corpo.put("valorCentavos", valor);
        corpo.put("tipo", tipo);
        corpo.put("categoria", categoria);
        return corpo;
    }

    private void lancar(String descricao, String tipo, long valor, LocalDate data, String categoria) throws Exception {
        api.post("/financeiro/lancamentos", admin, corpo(descricao, tipo, valor, data, categoria), 200);
    }
}
