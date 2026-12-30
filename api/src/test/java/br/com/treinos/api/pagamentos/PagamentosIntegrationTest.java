package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import db.migration.V073__historico_financeiro_parcial;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Pagamentos do aluno ao treinador, ponta a ponta: isolamento entre consultorias, permissões, regras de cobrança e de
 * datas, painel, lançamentos, CSV e LGPD. Só dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class PagamentosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private BaixaDeCobranca baixaDeCobranca;
    @Autowired private RotinaDeGeracaoDeCobrancas rotina;
    @Autowired private PlatformTransactionManager transacoes;

    /** UTF-8 com marca de ordem (BOM): o Excel abre o CSV com a acentuação certa. */
    private static final String MARCA_DE_ORDEM = String.valueOf((char) 0xFEFF);
    private static final String CABECALHO_DO_CSV =
            "registro;data;descricao;aluno;situacao;forma;pago_em;tipo;categoria;valor;historico_financeiro_parcial";

    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- ajudantes ----

    private JsonNode plano(String nome, long valor, String periodicidade) throws Exception {
        return plano(admin, nome, valor, periodicidade);
    }

    private JsonNode plano(JsonNode quem, String nome, long valor, String periodicidade) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome + " " + UUID.randomUUID());
        corpo.put("valorCentavos", valor);
        corpo.put("periodicidade", periodicidade);
        return api.post("/financeiro/planos", quem, corpo, 200);
    }

    private JsonNode contratar(UUID aluno, JsonNode plano, LocalDate inicio, int dia) throws Exception {
        return contratar(admin, aluno, plano, inicio, dia);
    }

    private JsonNode contratar(JsonNode quem, UUID aluno, JsonNode plano, LocalDate inicio, int dia) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("planoComercialId", plano.get("id").asString());
        corpo.put("inicio", inicio.toString());
        corpo.put("diaVencimento", dia);
        corpo.put("gerarMesesAnteriores", true); // estes testes cobrem a geração desde o início (D10: ContratarNoPassadoIntegrationTest)
        return api.post("/alunos/" + aluno + "/contratacoes", quem, corpo, 200);
    }

    /** Contrata hoje, com vencimento hoje (o dia do mês de hoje): a cobrança nasce aberta e ainda não vencida. */
    private JsonNode contratarHoje(UUID aluno, JsonNode plano) throws Exception {
        return contratar(aluno, plano, hoje, hoje.getDayOfMonth());
    }

    private UUID aluno() throws Exception {
        return api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
    }

    /** Da competência mais nova para a mais antiga. */
    private JsonNode cobrancas(UUID aluno) throws Exception {
        return cobrancas(admin, aluno);
    }

    private JsonNode cobrancas(JsonNode quem, UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/cobrancas", quem, 200);
    }

    private JsonNode porCompetencia(UUID aluno, LocalDate competencia) throws Exception {
        return porCompetencia(admin, aluno, competencia);
    }

    private JsonNode porCompetencia(JsonNode quem, UUID aluno, LocalDate competencia) throws Exception {
        for (JsonNode c : cobrancas(quem, aluno)) {
            if (competencia.toString().equals(c.get("competencia").asString())) {
                return c;
            }
        }
        throw new AssertionError("Sem cobrança na competência pedida.");
    }

    private JsonNode baixar(JsonNode cobranca, LocalDate data, int esperado) throws Exception {
        return baixar(admin, cobranca, data, esperado);
    }

    private JsonNode baixar(JsonNode quem, JsonNode cobranca, LocalDate data, int esperado) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("data", data.toString());
        corpo.put("forma", "PIX_DIRETO");
        corpo.put("versao", cobranca.get("versao").asLong());
        return api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", quem, corpo, esperado);
    }

    private JsonNode motivo(String caminho, JsonNode cobranca, int esperado) throws Exception {
        return motivo(admin, caminho, cobranca, esperado);
    }

    private JsonNode motivo(JsonNode quem, String caminho, JsonNode cobranca, int esperado) throws Exception {
        return api.post(caminho, quem, Map.of("motivo", "Motivo fictício", "versao", cobranca.get("versao").asLong()), esperado);
    }

    /** Move o vencimento da cobrança para N dias atrás (vencida, sem passar pelo calendário). */
    private void vencerHaDias(JsonNode cobranca, int dias) {
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?::uuid", hoje.minusDays(dias).toString(),
                cobranca.get("id").asString());
    }

    /** A rotina diária na consultoria do admin, com "hoje" no dia dado: gera cada mês até o primeiro vencimento a partir dele. */
    private void gerarAte(LocalDate dia) {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.get("usuario").get("id").asString());
        rotina.rodarNa(consultoria, dia);
    }

    /** Pagar e cancelar não geram nada (D1): o mês seguinte nasce pela rotina, aqui chamada com o dia daqui a um mês. */
    private void gerarSeguinte() {
        gerarAte(hoje.plusMonths(1));
    }

    /** Estorna pelo serviço comum de baixa, sem conferir a versão, na consultoria do aluno. */
    private void estornar(UUID aluno, JsonNode cobranca) {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
        UUID cobrancaId = UUID.fromString(cobranca.get("id").asString());
        var tx = new TransactionTemplate(transacoes);
        var resultado = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.estornar(cobrancaId, "Devolvido", null)));
        assertThat(resultado.cobranca().getSituacao()).isEqualTo(CobrancaAluno.Situacao.ESTORNADA);
    }

    /** Contesta pelo serviço comum de baixa, sem conferir a versão, na consultoria do aluno. */
    private void contestar(UUID aluno, JsonNode cobranca) {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
        UUID cobrancaId = UUID.fromString(cobranca.get("id").asString());
        var tx = new TransactionTemplate(transacoes);
        var resultado = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.contestar(cobrancaId, "Contestou", null)));
        assertThat(resultado.cobranca().getSituacao()).isEqualTo(CobrancaAluno.Situacao.CONTESTADA);
    }

    /** Os valores de um campo em cada item de uma lista. */
    private static Set<String> campo(JsonNode itens, String campo) {
        Set<String> valores = new java.util.HashSet<>();
        itens.forEach(i -> valores.add(i.get(campo).asString()));
        return valores;
    }

    private static String codigo(JsonNode erro) {
        return erro.path("codigo").asString();
    }

    private static boolean nulo(JsonNode n) {
        return n == null || n.isNull() || n.isMissingNode();
    }

    private static JsonNode semOCampo(JsonNode resposta, String campo) {
        ObjectNode copia = (ObjectNode) resposta.deepCopy();
        copia.remove(campo);
        return copia;
    }

    /** É um número e é 0 (não vale nulo: {@code asLong()} de nulo também dá 0). */
    private static boolean zero(JsonNode n) {
        return n != null && n.isNumber() && n.asLong() == 0;
    }

    private int auditorias(String acao, String entidadeId) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?::uuid",
                Integer.class, acao, entidadeId);
        return n == null ? 0 : n;
    }

    private JsonNode membro(String nome, Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + nome + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", nome, "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- plano comercial ----

    @Test
    void planoComercialValidaOsLimitesENomeEmUsoEArquivar() throws Exception {
        JsonNode plano = plano("Consultoria mensal", 25000, "MENSAL");
        assertThat(plano.get("valorCentavos").asLong()).isEqualTo(25000);
        assertThat(plano.has("aceitaPix")).isFalse();
        assertThat(plano.has("maxParcelas")).isFalse();
        assertThat(plano.has("taxaCartao")).isFalse();
        assertThat(plano.get("arquivado").asBoolean()).isFalse();

        Map<String, Object> repetido = new LinkedHashMap<>();
        repetido.put("nome", plano.get("nome").asString().toUpperCase(java.util.Locale.ROOT));
        repetido.put("valorCentavos", 1000);
        repetido.put("periodicidade", "MENSAL");
        assertThat(codigo(api.post("/financeiro/planos", admin, repetido, 409))).isEqualTo("PLANO_COMERCIAL_NOME_EM_USO");

        for (long invalido : new long[] {0, -1, PagamentosDtos.VALOR_MAXIMO + 1}) {
            api.post("/financeiro/planos", admin,
                    Map.of("nome", "Inválido " + UUID.randomUUID(), "valorCentavos", invalido, "periodicidade", "MENSAL"), 400);
        }
        api.post("/financeiro/planos", admin,
                Map.of("nome", "No teto " + UUID.randomUUID(), "valorCentavos", PagamentosDtos.VALOR_MAXIMO,
                        "periodicidade", "ANUAL"), 200);

        Map<String, Object> alteracao = new LinkedHashMap<>();
        alteracao.put("nome", plano.get("nome").asString());
        alteracao.put("valorCentavos", 26000);
        alteracao.put("periodicidade", "MENSAL");
        alteracao.put("versao", plano.get("versao").asLong());
        JsonNode alterado = api.put("/financeiro/planos/" + plano.get("id").asString(), admin, alteracao, 200);
        assertThat(alterado.get("valorCentavos").asLong()).isEqualTo(26000);
        assertThat(codigo(api.put("/financeiro/planos/" + plano.get("id").asString(), admin, alteracao, 409)))
                .isEqualTo("CONFLITO_EDICAO");

        UUID aluno = aluno();
        JsonNode arquivado = api.post("/financeiro/planos/" + plano.get("id").asString() + "/arquivar", admin,
                Map.of("versao", alterado.get("versao").asLong()), 200);
        assertThat(arquivado.get("arquivado").asBoolean()).isTrue();
        assertThat(codigo(api.put("/financeiro/planos/" + plano.get("id").asString(), admin, alteracao, 409)))
                .isIn("PLANO_COMERCIAL_ARQUIVADO", "CONFLITO_EDICAO");
        assertThat(codigo(api.post("/alunos/" + aluno + "/contratacoes", admin,
                Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", 10), 409)))
                .isEqualTo("PLANO_COMERCIAL_ARQUIVADO");

        assertThat(api.get("/financeiro/planos", admin, 200).valueStream().map(n -> n.get("id").asString()))
                .doesNotContain(plano.get("id").asString());
        assertThat(api.get("/financeiro/planos?arquivados=true", admin, 200).valueStream().map(n -> n.get("id").asString()))
                .contains(plano.get("id").asString());
        assertThat(auditorias("PLANO_COMERCIAL_CRIADO", plano.get("id").asString())).isEqualTo(1);
    }

    // ---- isolamento e permissões ----

    @Test
    void outraConsultoriaNaoVeNemAlteraNada() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano isolado", 10000, "MENSAL");
        JsonNode contratacao = contratarHoje(aluno, plano);
        JsonNode cobranca = cobrancas(aluno).get(0);
        JsonNode lancamento = api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao",
                "Entrada fictícia", "valorCentavos", 500, "tipo", "ENTRADA"), 200);

        JsonNode outro = api.novoTreinador();
        UUID alunoDoOutro = api.criarAluno(outro, "Aluno do Outro");
        assertThat(api.get("/financeiro/planos", outro, 200)).isEmpty();
        assertThat(api.get("/financeiro/cobrancas", outro, 200).get("itens")).isEmpty();
        assertThat(api.get("/financeiro/lancamentos", outro, 200).get("itens")).isEmpty();
        // O previsto da outra consultoria é 0 (consulta válida e vazia), nunca o da primeira.
        assertThat(zero(api.get("/financeiro/numeros?meses=6", outro, 200).get("previstoCentavos"))).isTrue();

        api.get("/alunos/" + aluno + "/contratacoes", outro, 404);
        api.get("/alunos/" + aluno + "/cobrancas", outro, 404);
        api.post("/alunos/" + aluno + "/contratacoes", outro,
                Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", 5), 404);
        api.post("/alunos/" + alunoDoOutro + "/contratacoes", outro,
                Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", 5), 404);
        String contratacaoId = contratacao.get("id").asString();
        api.put("/contratacoes/" + contratacaoId, outro, Map.of("valorCentavos", 1, "diaVencimento", 5, "versao", 0), 404);
        api.post("/contratacoes/" + contratacaoId + "/pausar", outro, Map.of("versao", 0), 404);
        api.post("/contratacoes/" + contratacaoId + "/retomar", outro, Map.of("versao", 0), 404);
        api.post("/contratacoes/" + contratacaoId + "/encerrar", outro, Map.of("versao", 0), 404);
        String cobrancaId = cobranca.get("id").asString();
        api.post("/cobrancas/" + cobrancaId + "/baixa-manual", outro,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", 0), 404);
        api.post("/cobrancas/" + cobrancaId + "/desfazer-baixa", outro, Map.of("motivo", "x", "versao", 0), 404);
        api.post("/cobrancas/" + cobrancaId + "/cancelar", outro, Map.of("motivo", "x", "versao", 0), 404);
        api.put("/financeiro/planos/" + plano.get("id").asString(), outro,
                Map.of("nome", "Roubado", "valorCentavos", 1, "periodicidade", "MENSAL", "versao", 0), 404);
        api.post("/financeiro/planos/" + plano.get("id").asString() + "/arquivar", outro, Map.of("versao", 0), 404);
        api.put("/financeiro/lancamentos/" + lancamento.get("id").asString(), outro, Map.of("data", hoje.toString(),
                "descricao", "x", "valorCentavos", 1, "tipo", "SAIDA", "versao", 0), 404);
        api.delete("/financeiro/lancamentos/" + lancamento.get("id").asString() + "?versao=0", outro, 404);

        assertThat(cobrancas(aluno).get(0).get("situacao").asString()).isEqualTo("ABERTA");
    }

    @Test
    void painelInadimplentesCsvELancamentosNuncaMisturamConsultorias() throws Exception {
        JsonNode outro = api.novoTreinador();
        String nomeA1 = "Alice Fictícia Alfa " + UUID.randomUUID();
        String nomeA2 = "Aline Fictícia Alfa " + UUID.randomUUID();
        String nomeB1 = "Bruno Fictício Beta " + UUID.randomUUID();
        String nomeB2 = "Bianca Fictícia Beta " + UUID.randomUUID();
        UUID a1 = api.criarAluno(admin, nomeA1);
        UUID a2 = api.criarAluno(admin, nomeA2);
        UUID b1 = api.criarAluno(outro, nomeB1);
        UUID b2 = api.criarAluno(outro, nomeB2);

        JsonNode planoA1 = plano(admin, "Plano Alfa pago", 11111, "MENSAL");
        JsonNode planoA2 = plano(admin, "Plano Alfa atrasado", 22222, "MENSAL");
        JsonNode planoB1 = plano(outro, "Plano Beta pago", 77777, "MENSAL");
        JsonNode planoB2 = plano(outro, "Plano Beta atrasado", 66666, "MENSAL");
        contratar(admin, a1, planoA1, hoje, hoje.getDayOfMonth());
        contratar(admin, a2, planoA2, hoje, hoje.getDayOfMonth());
        contratar(outro, b1, planoB1, hoje, hoje.getDayOfMonth());
        contratar(outro, b2, planoB2, hoje, hoje.getDayOfMonth());
        JsonNode pagaA1 = baixar(admin, cobrancas(admin, a1).get(0), hoje, 200);
        JsonNode pagaB1 = baixar(outro, cobrancas(outro, b1).get(0), hoje, 200);
        JsonNode atrasadaA2 = cobrancas(admin, a2).get(0);
        JsonNode atrasadaB2 = cobrancas(outro, b2).get(0);
        vencerHaDias(atrasadaA2, 2);
        vencerHaDias(atrasadaB2, 2);
        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Lançamento Alfa",
                "valorCentavos", 4444, "tipo", "ENTRADA"), 200);
        api.post("/financeiro/lancamentos", outro, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Lançamento Beta Secreto",
                "valorCentavos", 33333, "tipo", "ENTRADA"), 200);

        // ---- consultoria A: só os valores e nomes dela ----
        JsonNode painelA = api.get("/financeiro/painel", admin, 200);
        assertThat(painelA.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(11111);
        assertThat(painelA.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(painelA.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(22222);
        assertThat(painelA.get("cartoes").get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(1);
        assertThat(painelA.get("cartoes").get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(11111 + 22222);
        assertThat(painelA.get("serie").get(5).get("recebidoCentavos").asLong()).isEqualTo(11111);
        assertThat(painelA.get("porPlano")).hasSize(1);
        assertThat(painelA.get("porPlano").get(0).get("nome").asString()).startsWith("Plano Alfa pago");
        assertThat(painelA.get("porPlano").get(0).get("valorCentavos").asLong()).isEqualTo(11111);
        assertThat(painelA.get("movimentoDeAlunos").get(5).get("contratacoesNovas").asLong()).isEqualTo(2);
        assertThat(painelA.get("resultadoDoMes").get("recebidoCentavos").asLong()).isEqualTo(11111);
        assertThat(painelA.get("resultadoDoMes").get("entradasAvulsasCentavos").asLong()).isEqualTo(4444);
        assertThat(zero(painelA.get("resultadoDoMes").get("saidasAvulsasCentavos"))).isTrue();
        assertThat(painelA.get("resultadoDoMes").get("resultadoCentavos").asLong()).isEqualTo(11111 + 4444);
        assertThat(painelA.toString()).doesNotContain("Beta");
        JsonNode numerosA = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(numerosA.get("meses").get(5).get("recebidoCentavos").asLong()).isEqualTo(11111);
        // Pagar não gera a seguinte: a de A paga não deixa nada previsto, e a de A2 já venceu.
        assertThat(numerosA.get("previstoCentavos").asLong()).isZero();
        assertThat(numerosA.get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(11111 + 22222);

        JsonNode inadimplentesA = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(inadimplentesA.get("itens")).hasSize(1);
        assertThat(inadimplentesA.get("itens").get(0).get("alunoId").asString()).isEqualTo(a2.toString());
        assertThat(inadimplentesA.get("itens").get(0).get("alunoNome").asString()).isEqualTo(nomeA2);
        assertThat(inadimplentesA.get("itens").get(0).get("valorCentavos").asLong()).isEqualTo(22222);
        assertThat(inadimplentesA.get("total").asLong()).isEqualTo(1);
        assertThat(inadimplentesA.get("valorTotalCentavos").asLong()).isEqualTo(22222);
        assertThat(inadimplentesA.toString()).doesNotContain("Beta");

        JsonNode cobrancasA = api.get("/financeiro/cobrancas", admin, 200);
        assertThat(campo(cobrancasA.get("itens"), "alunoId")).containsExactlyInAnyOrder(a1.toString(), a2.toString());
        assertThat(cobrancasA.get("total").asLong()).isEqualTo(2);
        assertThat(cobrancasA.toString()).doesNotContain("Beta");

        JsonNode lancamentosA = api.get("/financeiro/lancamentos", admin, 200);
        assertThat(lancamentosA.get("itens")).hasSize(1);
        assertThat(lancamentosA.get("itens").get(0).get("descricao").asString()).isEqualTo("Lançamento Alfa");
        assertThat(lancamentosA.get("total").asLong()).isEqualTo(1);

        String periodo = "?de=" + hoje.minusDays(10) + "&ate=" + hoje.plusMonths(2);
        var respostaA = mvc.perform(MockMvcRequestBuilders.get("/financeiro/exportacao" + periodo)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn().getResponse();
        String csvA = respostaA.getContentAsString(StandardCharsets.UTF_8);
        assertThat(csvA).contains(nomeA1).contains(nomeA2).contains("Lançamento Alfa").contains(";111,11").contains(";222,22")
                .contains(";44,44");
        assertThat(csvA).doesNotContain("Beta").doesNotContain("777,77").doesNotContain("666,66").doesNotContain("333,33");

        // ---- consultoria B: o espelho ----
        JsonNode painelB = api.get("/financeiro/painel", outro, 200);
        assertThat(painelB.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(77777);
        assertThat(painelB.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(66666);
        assertThat(painelB.get("resultadoDoMes").get("entradasAvulsasCentavos").asLong()).isEqualTo(33333);
        assertThat(painelB.toString()).doesNotContain("Alfa");
        JsonNode inadimplentesB = api.get("/financeiro/inadimplentes", outro, 200);
        assertThat(campo(inadimplentesB.get("itens"), "alunoId")).containsExactly(b2.toString());
        assertThat(inadimplentesB.get("valorTotalCentavos").asLong()).isEqualTo(66666);
        assertThat(api.get("/financeiro/lancamentos", outro, 200).get("itens")).hasSize(1);
        var respostaB = mvc.perform(MockMvcRequestBuilders.get("/financeiro/exportacao" + periodo)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(outro))).andReturn().getResponse();
        String csvB = respostaB.getContentAsString(StandardCharsets.UTF_8);
        assertThat(csvB).contains(nomeB1).contains(nomeB2).contains("Lançamento Beta Secreto").contains(";777,77");
        assertThat(csvB).doesNotContain("Alfa").doesNotContain("111,11").doesNotContain("222,22").doesNotContain("44,44");

        // ---- cruzado: a de uma consultoria nunca alcança o aluno e a cobrança da outra ----
        api.get("/alunos/" + b1 + "/cobrancas", admin, 404);
        api.get("/alunos/" + a1 + "/cobrancas", outro, 404);
        baixar(admin, atrasadaB2, hoje, 404);
        motivo(admin, "/cobrancas/" + atrasadaB2.get("id").asString() + "/cancelar", atrasadaB2, 404);
        motivo(admin, "/cobrancas/" + pagaB1.get("id").asString() + "/desfazer-baixa", pagaB1, 404);
        baixar(outro, atrasadaA2, hoje, 404);
        motivo(outro, "/cobrancas/" + atrasadaA2.get("id").asString() + "/cancelar", atrasadaA2, 404);
        motivo(outro, "/cobrancas/" + pagaA1.get("id").asString() + "/desfazer-baixa", pagaA1, 404);

        // Nada mudou por causa das tentativas.
        assertThat(porCompetencia(outro, b2, hoje).get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(porCompetencia(outro, b1, hoje).get("situacao").asString()).isEqualTo("PAGA");
        assertThat(porCompetencia(admin, a2, hoje).get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(porCompetencia(admin, a1, hoje).get("situacao").asString()).isEqualTo("PAGA");
        for (JsonNode c : List.of(atrasadaA2, pagaA1, atrasadaB2, pagaB1)) {
            assertThat(auditorias("COBRANCA_CANCELADA", c.get("id").asString())).isZero();
            assertThat(auditorias("COBRANCA_BAIXA_DESFEITA", c.get("id").asString())).isZero();
        }
        assertThat(auditorias("PAGAMENTO_MANUAL_REGISTRADO", atrasadaA2.get("id").asString())).isZero();
        assertThat(auditorias("PAGAMENTO_MANUAL_REGISTRADO", atrasadaB2.get("id").asString())).isZero();
    }

    @Test
    void cadaRotaPedeAPermissaoCerta() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano de permissão", 10000, "MENSAL");
        contratarHoje(aluno, plano);
        JsonNode cobranca = cobrancas(aluno).get(0);

        JsonNode semFinanceiro = membro("Sem financeiro", Set.of("ALUNO_LER"));
        for (String rota : List.of("/financeiro/planos", "/financeiro/cobrancas", "/financeiro/numeros", "/financeiro/painel",
                "/financeiro/inadimplentes", "/financeiro/inadimplentes/por-aluno", "/financeiro/alunos-em-atraso",
                "/financeiro/lancamentos", "/alunos/" + aluno + "/contratacoes",
                "/alunos/" + aluno + "/cobrancas")) {
            api.get(rota, semFinanceiro, 403);
        }
        api.get("/financeiro/exportacao?de=" + hoje + "&ate=" + hoje, semFinanceiro, 403);

        JsonNode leitor = membro("Leitor financeiro", Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        for (String rota : List.of("/financeiro/planos", "/financeiro/cobrancas", "/financeiro/numeros?meses=6",
                "/financeiro/painel", "/financeiro/inadimplentes", "/financeiro/inadimplentes/por-aluno",
                "/financeiro/alunos-em-atraso", "/financeiro/lancamentos",
                "/alunos/" + aluno + "/contratacoes", "/alunos/" + aluno + "/cobrancas")) {
            api.get(rota, leitor, 200);
        }
        api.post("/financeiro/planos", leitor,
                Map.of("nome", "Não pode", "valorCentavos", 100, "periodicidade", "MENSAL"), 403);
        api.post("/alunos/" + aluno + "/contratacoes", leitor,
                Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", 5), 403);
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", leitor,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", 0), 403);
        api.post("/financeiro/lancamentos", leitor,
                Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "x", "valorCentavos", 1, "tipo", "ENTRADA"), 403);

        JsonNode gestor = membro("Gestor financeiro", Set.of("FINANCEIRO_ALTERAR", "FINANCEIRO_LER", "ALUNO_LER"));
        api.post("/financeiro/planos", gestor,
                Map.of("nome", "Do gestor " + UUID.randomUUID(), "valorCentavos", 100, "periodicidade", "MENSAL"), 200);

        JsonNode alunoLogado = api.convidarEEntrar(admin, aluno);
        api.get("/financeiro/planos", alunoLogado, 403);
        api.get("/financeiro/painel", alunoLogado, 403);
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/cancelar", alunoLogado,
                Map.of("motivo", "x", "versao", 0), 403);
        api.get("/financeiro/planos", null, 401);
        api.get("/aluno/financeiro", admin, 403);
    }

    @Test
    void alunoVeSoOProprioFinanceiroSemTextoInternoDoTreinador() throws Exception {
        UUID alunoA = aluno();
        UUID alunoB = aluno();
        JsonNode plano = plano("Plano do aluno", 12000, "MENSAL");
        contratarHoje(alunoA, plano);
        JsonNode planoB = plano("Plano do outro", 99000, "TRIMESTRAL");
        contratarHoje(alunoB, planoB);
        JsonNode cobrancaA = cobrancas(alunoA).get(0);
        api.post("/cobrancas/" + cobrancaA.get("id").asString() + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "observacao", "Anotação interna fictícia",
                        "versao", cobrancaA.get("versao").asLong()), 200);
        gerarSeguinte();

        JsonNode loginA = api.convidarEEntrar(admin, alunoA);
        JsonNode meu = api.get("/aluno/financeiro", loginA, 200);
        assertThat(meu.get("plano").get("valorCentavos").asLong()).isEqualTo(12000);
        assertThat(meu.get("plano").get("planoNome").asString()).startsWith("Plano do aluno");
        assertThat(meu.get("historico")).hasSize(1);
        assertThat(meu.get("abertas")).hasSize(1);
        String texto = meu.toString();
        assertThat(texto).doesNotContain("Anotação interna").doesNotContain("99000").doesNotContain("observacao")
                .doesNotContain("baixaPor").doesNotContain("motivo\"").doesNotContain("provedor").doesNotContain("alunoNome");

        JsonNode semPlano = api.convidarEEntrar(admin, aluno());
        JsonNode vazio = api.get("/aluno/financeiro", semPlano, 200);
        assertThat(nulo(vazio.get("plano"))).isTrue();
        assertThat(vazio.get("abertas")).isEmpty();

        var resposta = mvc.perform(MockMvcRequestBuilders.get("/aluno/financeiro")
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginA))).andReturn().getResponse();
        assertThat(resposta.getHeader("Cache-Control")).contains("no-store");
        // O aluno não tem rota para escolher o aluno nem para pagar.
        // Um alunoId na consulta é ignorado: a resposta é idêntica à do próprio aluno e não traz nada do outro.
        JsonNode comIdDoOutro = api.get("/aluno/financeiro?alunoId=" + alunoB, loginA, 200);
        assertThat(comIdDoOutro).isEqualTo(meu);
        assertThat(comIdDoOutro.get("plano").get("valorCentavos").asLong()).isEqualTo(12000);
        assertThat(comIdDoOutro.get("abertas")).hasSize(1);
        assertThat(comIdDoOutro.get("historico")).hasSize(1);
        assertThat(comIdDoOutro.toString()).doesNotContain("99000").doesNotContain("Plano do outro")
                .doesNotContain(cobrancas(alunoB).get(0).get("id").asString());
        api.post("/cobrancas/" + cobrancaA.get("id").asString() + "/baixa-manual", loginA,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", 0), 403);
    }

    // ---- contratação ----

    @Test
    void valorVemDoServidorEOCorpoComValorEIgnorado() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano de valor", 10000, "MENSAL");

        Map<String, Object> diferenteSemMotivo = new LinkedHashMap<>();
        diferenteSemMotivo.put("planoComercialId", plano.get("id").asString());
        diferenteSemMotivo.put("valorCentavos", 8000);
        diferenteSemMotivo.put("inicio", hoje.toString());
        diferenteSemMotivo.put("diaVencimento", hoje.getDayOfMonth());
        assertThat(codigo(api.post("/alunos/" + aluno + "/contratacoes", admin, diferenteSemMotivo, 422)))
                .isEqualTo("CONTRATACAO_INVALIDA");
        diferenteSemMotivo.put("motivoValor", "Desconto combinado fictício");
        JsonNode contratacao = api.post("/alunos/" + aluno + "/contratacoes", admin, diferenteSemMotivo, 200);
        assertThat(contratacao.get("valorCentavos").asLong()).isEqualTo(8000);
        assertThat(cobrancas(aluno).get(0).get("valorCentavos").asLong()).isEqualTo(8000);

        // Corpo da baixa com um valor inventado: o campo não existe no contrato e a cobrança mantém o valor.
        JsonNode cobranca = cobrancas(aluno).get(0);
        Map<String, Object> baixa = new HashMap<>();
        baixa.put("data", hoje.toString());
        baixa.put("forma", "DINHEIRO");
        baixa.put("versao", cobranca.get("versao").asLong());
        baixa.put("valorCentavos", 1);
        baixa.put("valorPagoCentavos", 1);
        JsonNode paga = api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", admin, baixa, 200);
        assertThat(paga.get("valorCentavos").asLong()).isEqualTo(8000);
        assertThat(jdbc.queryForObject("select valor_centavos from cobranca_aluno where id = ?::uuid", Long.class,
                cobranca.get("id").asString())).isEqualTo(8000L);

        UUID outro = aluno();
        JsonNode semValor = contratarHoje(outro, plano);
        assertThat(semValor.get("valorCentavos").asLong()).isEqualTo(10000);
        assertThat(nulo(semValor.get("motivoValor"))).isTrue();
    }

    @Test
    void contratarConferePeriodoEDiaEUmaContratacaoVigenteSo() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano de regras", 10000, "MENSAL");
        for (int dia : new int[] {0, 32}) {
            api.post("/alunos/" + aluno + "/contratacoes", admin,
                    Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", dia), 400);
        }
        assertThat(codigo(api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId",
                plano.get("id").asString(), "inicio", hoje.minusYears(11).toString(), "diaVencimento", 5), 422)))
                .isEqualTo("CONTRATACAO_INVALIDA");
        assertThat(codigo(api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId",
                plano.get("id").asString(), "inicio", hoje.plusYears(2).toString(), "diaVencimento", 5), 422)))
                .isEqualTo("CONTRATACAO_INVALIDA");

        JsonNode contratacao = contratarHoje(aluno, plano);
        assertThat(contratacao.get("situacao").asString()).isEqualTo("ATIVA");
        assertThat(auditorias("CONTRATACAO_CRIADA", contratacao.get("id").asString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select resumo from auditoria where acao = 'CONTRATACAO_CRIADA' and entidade_id = ?::uuid",
                String.class, contratacao.get("id").asString())).isEqualTo("Contratou um plano comercial para um aluno.");
        assertThat(codigo(api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId",
                plano.get("id").asString(), "inicio", hoje.toString(), "diaVencimento", 5), 409))).isEqualTo("CONTRATACAO_VIGENTE");
        assertThat(cobrancas(aluno)).hasSize(1);

        JsonNode encerrada = api.post("/contratacoes/" + contratacao.get("id").asString() + "/encerrar", admin,
                Map.of("versao", contratacao.get("versao").asLong()), 200);
        assertThat(encerrada.get("situacao").asString()).isEqualTo("ENCERRADA");
        api.post("/contratacoes/" + contratacao.get("id").asString() + "/encerrar", admin,
                Map.of("versao", 999), 200);
        assertThat(auditorias("CONTRATACAO_ENCERRADA", contratacao.get("id").asString())).isEqualTo(1);
        assertThat(codigo(api.post("/contratacoes/" + contratacao.get("id").asString() + "/pausar", admin,
                Map.of("versao", encerrada.get("versao").asLong()), 409))).isEqualTo("CONTRATACAO_ENCERRADA");
        contratarHoje(aluno, plano);
        assertThat(api.get("/alunos/" + aluno + "/contratacoes", admin, 200)).hasSize(2);
    }

    @Test
    void duasContratacoesAoMesmoTempoDeixamUmaSo() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano da corrida", 10000, "MENSAL");
        Map<String, Object> corpo = Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(),
                "diaVencimento", hoje.getDayOfMonth());
        String texto = json.writeValueAsString(corpo);
        Callable<Integer> contratar = () -> mvc.perform(MockMvcRequestBuilders.post("/alunos/" + aluno + "/contratacoes")
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content(texto)).andReturn().getResponse().getStatus();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<Integer>> futuros = pool.invokeAll(List.of(contratar, contratar));
            List<Integer> status = new ArrayList<>();
            for (Future<Integer> f : futuros) {
                status.add(f.get());
            }
            assertThat(status).containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdownNow();
        }
        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid and situacao <> 'ENCERRADA'",
                Integer.class, aluno.toString())).isEqualTo(1);
        assertThat(cobrancas(aluno)).hasSize(1);
    }

    @Test
    void alunoInativoEAnonimizadoNaoContratam() throws Exception {
        UUID inativo = aluno();
        JsonNode plano = plano("Plano de aluno que saiu", 10000, "MENSAL");
        api.patch("/alunos/" + inativo + "/situacao", admin, Map.of("ativo", false), 200);
        Map<String, Object> corpo = Map.of("planoComercialId", plano.get("id").asString(), "inicio", hoje.toString(),
                "diaVencimento", 5);
        assertThat(codigo(api.post("/alunos/" + inativo + "/contratacoes", admin, corpo, 409))).isEqualTo("ALUNO_INATIVO");

        UUID anonimizado = api.criarAluno(admin, "Maria Fictícia Anonimizada");
        api.patch("/alunos/" + anonimizado + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + anonimizado + "/anonimizar", admin, Map.of("nomeConfirmado", "Maria Fictícia Anonimizada"), 200);
        assertThat(codigo(api.post("/alunos/" + anonimizado + "/contratacoes", admin, corpo, 409))).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid", Integer.class,
                anonimizado.toString())).isZero();
    }

    @Test
    void alterarAtualizaSoAsAbertasQueNaoVenceram() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano de alteração", 10000, "MENSAL");
        JsonNode contratacao = contratarHoje(aluno, plano);
        String id = contratacao.get("id").asString();

        Map<String, Object> semMotivo = new LinkedHashMap<>();
        semMotivo.put("valorCentavos", 12000);
        semMotivo.put("diaVencimento", hoje.getDayOfMonth());
        semMotivo.put("versao", contratacao.get("versao").asLong());
        assertThat(codigo(api.put("/contratacoes/" + id, admin, semMotivo, 422))).isEqualTo("CONTRATACAO_INVALIDA");

        semMotivo.put("motivoValor", "Acerto fictício");
        JsonNode alterada = api.put("/contratacoes/" + id, admin, semMotivo, 200);
        assertThat(alterada.get("valorCentavos").asLong()).isEqualTo(12000);
        assertThat(cobrancas(aluno).get(0).get("valorCentavos").asLong()).isEqualTo(12000);
        assertThat(auditorias("CONTRATACAO_ALTERADA", id)).isEqualTo(1);
        assertThat(codigo(api.put("/contratacoes/" + id, admin, semMotivo, 409))).isEqualTo("CONFLITO_EDICAO");

        // A cobrança vence (data mudada no banco): a edição seguinte não a toca.
        jdbc.update("update cobranca_aluno set vencimento = ?::date where contratacao_id = ?::uuid", hoje.minusDays(5).toString(), id);
        Map<String, Object> outra = new LinkedHashMap<>();
        outra.put("valorCentavos", 13000);
        outra.put("motivoValor", "Outro acerto fictício");
        outra.put("diaVencimento", 20);
        outra.put("versao", alterada.get("versao").asLong());
        api.put("/contratacoes/" + id, admin, outra, 200);
        JsonNode vencida = cobrancas(aluno).get(0);
        assertThat(vencida.get("valorCentavos").asLong()).isEqualTo(12000);
        assertThat(vencida.get("vencimento").asString()).isEqualTo(hoje.minusDays(5).toString());

        // Valor de volta ao do plano: o motivo some.
        JsonNode atual = api.get("/alunos/" + aluno + "/contratacoes", admin, 200).get(0);
        JsonNode igual = api.put("/contratacoes/" + id, admin, Map.of("valorCentavos", 10000, "diaVencimento", 20,
                "versao", atual.get("versao").asLong()), 200);
        assertThat(nulo(igual.get("motivoValor"))).isTrue();
    }

    // ---- cobranças ----

    @Test
    void baixaManualEIdempotenteConferePeriodoEVersao() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano da baixa", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);
        String id = aberta.get("id").asString();

        baixar(aberta, hoje.plusDays(1), 422);
        baixar(aberta, LocalDate.of(1999, 12, 31), 422);
        api.post("/cobrancas/" + id + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "PIX", "versao", aberta.get("versao").asLong()), 422);
        api.post("/cobrancas/" + id + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", aberta.get("versao").asLong() + 7), 409);

        JsonNode paga = baixar(aberta, hoje, 200);
        assertThat(paga.get("situacao").asString()).isEqualTo("PAGA");
        assertThat(paga.get("pagoEm").asString()).isEqualTo(hoje.toString());
        assertThat(paga.get("provedor").asString()).isEqualTo("MANUAL");
        assertThat(paga.get("versao").asLong()).isGreaterThan(aberta.get("versao").asLong());
        assertThat(paga.get("vencida").asBoolean()).isFalse();

        // Repetir (mesmo com a versão velha) devolve o estado atual e não duplica a auditoria nem a cobrança seguinte.
        JsonNode repetida = baixar(aberta, hoje, 200);
        assertThat(repetida.get("versao").asLong()).isEqualTo(paga.get("versao").asLong());
        assertThat(auditorias("PAGAMENTO_MANUAL_REGISTRADO", id)).isEqualTo(1);
        assertThat(cobrancas(aluno)).as("pagar não gera cobrança").hasSize(1);
        assertThat(jdbc.queryForObject("select resumo from auditoria where acao = 'PAGAMENTO_MANUAL_REGISTRADO' and entidade_id = ?::uuid",
                String.class, id)).isEqualTo("Registrou o pagamento de uma cobrança.");

        // Cancelar uma cobrança paga não vale.
        assertThat(codigo(motivo("/cobrancas/" + id + "/cancelar", paga, 409))).isEqualTo("COBRANCA_NAO_ABERTA");
    }

    @Test
    void desfazerBaixaVoltaParaAbertaEExigeMotivoEBaixaManual() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do desfazer", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);
        String id = aberta.get("id").asString();

        // Desfazer em cobrança que não está paga não muda nada.
        JsonNode semMudar = motivo("/cobrancas/" + id + "/desfazer-baixa", aberta, 200);
        assertThat(semMudar.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(auditorias("COBRANCA_BAIXA_DESFEITA", id)).isZero();

        JsonNode paga = baixar(aberta, hoje, 200);
        api.post("/cobrancas/" + id + "/desfazer-baixa", admin, Map.of("versao", paga.get("versao").asLong()), 400);
        api.post("/cobrancas/" + id + "/desfazer-baixa", admin, Map.of("motivo", "  ", "versao", paga.get("versao").asLong()), 400);
        api.post("/cobrancas/" + id + "/desfazer-baixa", admin, Map.of("motivo", "Erro", "versao", paga.get("versao").asLong() + 5), 409);

        JsonNode reaberta = motivo("/cobrancas/" + id + "/desfazer-baixa", paga, 200);
        assertThat(reaberta.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(nulo(reaberta.get("pagoEm"))).isTrue();
        assertThat(nulo(reaberta.get("forma"))).isTrue();
        assertThat(auditorias("COBRANCA_BAIXA_DESFEITA", id)).isEqualTo(1);

        // Baixa que não é manual não se desfaz por aqui.
        JsonNode denovo = baixar(reaberta, hoje, 200);
        jdbc.update("update cobranca_aluno set provedor = 'OUTRO_PROVEDOR' where id = ?::uuid", id);
        assertThat(codigo(motivo("/cobrancas/" + id + "/desfazer-baixa", denovo, 409))).isEqualTo("BAIXA_NAO_MANUAL");
    }

    @Test
    void cancelarSoCobrancaAbertaEPulaOPeriodo() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do cancelar", 10000, "MENSAL"));
        JsonNode primeira = cobrancas(aluno).get(0);
        String id = primeira.get("id").asString();

        JsonNode cancelada = motivo("/cobrancas/" + id + "/cancelar", primeira, 200);
        assertThat(cancelada.get("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(cancelada.get("motivo").asString()).isEqualTo("Motivo fictício");
        // Cancelar não gera nada: a competência cancelada segue ocupada e a rotina vai para a seguinte.
        assertThat(cobrancas(aluno)).hasSize(1);
        gerarSeguinte();
        assertThat(cobrancas(aluno)).hasSize(2);
        // Repetir devolve o mesmo estado, sem nova auditoria nem nova cobrança.
        motivo("/cobrancas/" + id + "/cancelar", primeira, 200);
        assertThat(auditorias("COBRANCA_CANCELADA", id)).isEqualTo(1);
        assertThat(cobrancas(aluno)).hasSize(2);
        api.post("/cobrancas/" + id + "/cancelar", admin, Map.of("versao", 0), 400);
        // Uma cobrança cancelada não recebe baixa.
        assertThat(codigo(baixar(cancelada, hoje, 409))).isEqualTo("COBRANCA_NAO_ABERTA");
    }

    @Test
    void vencidaECalculadaPelaDataENuncaGravada() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarHoje(aluno, plano("Plano da vencida", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);
        assertThat(aberta.get("vencida").asBoolean()).isFalse();
        assertThat(nulo(aberta.get("diasDeAtraso"))).isTrue();

        jdbc.update("update cobranca_aluno set vencimento = ?::date where contratacao_id = ?::uuid",
                hoje.minusDays(3).toString(), contratacao.get("id").asString());
        JsonNode vencida = cobrancas(aluno).get(0);
        assertThat(vencida.get("vencida").asBoolean()).isTrue();
        assertThat(vencida.get("diasDeAtraso").asLong()).isEqualTo(3);
        assertThat(vencida.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(jdbc.queryForObject("select situacao from cobranca_aluno where id = ?::uuid", String.class,
                vencida.get("id").asString())).isEqualTo("ABERTA");

        assertThat(api.get("/financeiro/cobrancas?situacao=VENCIDA", admin, 200).get("itens")).hasSize(1);
        assertThat(api.get("/financeiro/cobrancas?situacao=ABERTA", admin, 200).get("itens")).hasSize(1);
        assertThat(api.get("/financeiro/cobrancas?situacao=PAGA", admin, 200).get("itens")).isEmpty();
        api.get("/financeiro/cobrancas?situacao=INVENTADA", admin, 400);
        api.get("/financeiro/cobrancas?de=" + hoje + "&ate=" + hoje.minusDays(1), admin, 400);
        assertThat(api.get("/financeiro/cobrancas?de=" + hoje.minusDays(3) + "&ate=" + hoje.minusDays(3), admin, 200)
                .get("itens")).hasSize(1);

        JsonNode inadimplentes = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(inadimplentes.get("itens")).hasSize(1);
        assertThat(inadimplentes.get("itens").get(0).get("diasDeAtraso").asLong()).isEqualTo(3);
        assertThat(inadimplentes.get("valorTotalCentavos").asLong()).isEqualTo(10000);

        // Paga, deixa de ser vencida.
        baixar(vencida, hoje, 200);
        assertThat(api.get("/financeiro/inadimplentes", admin, 200).get("itens")).isEmpty();
    }

    // ---- próxima cobrança e datas ----

    @Test
    void proximaCobrancaNascePorUltimaPagaSemDuplicarNemComDesfazerEPagarDeNovo() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarHoje(aluno, plano("Plano da sequência", 10000, "MENSAL"));
        JsonNode primeira = cobrancas(aluno).get(0);
        assertThat(primeira.get("competencia").asString()).isEqualTo(hoje.toString());

        JsonNode paga = baixar(primeira, hoje, 200);
        assertThat(cobrancas(aluno)).as("pagar não gera").hasSize(1);
        gerarSeguinte();
        assertThat(cobrancas(aluno)).hasSize(2);
        assertThat(cobrancas(aluno).get(0).get("competencia").asString()).isEqualTo(hoje.plusMonths(1).toString());
        baixar(primeira, hoje, 200);
        assertThat(cobrancas(aluno)).hasSize(2);

        JsonNode reaberta = motivo("/cobrancas/" + primeira.get("id").asString() + "/desfazer-baixa", paga, 200);
        baixar(reaberta, hoje, 200);
        assertThat(cobrancas(aluno)).as("desfazer e pagar de novo não cria outra").hasSize(2);

        // Pular o período: a cancelada continua ocupada e a rotina gera a seguinte.
        JsonNode segunda = cobrancas(aluno).get(0);
        motivo("/cobrancas/" + segunda.get("id").asString() + "/cancelar", segunda, 200);
        assertThat(cobrancas(aluno)).hasSize(2);
        gerarAte(hoje.plusMonths(2));
        JsonNode todas = cobrancas(aluno);
        assertThat(todas).hasSize(3);
        assertThat(todas.get(0).get("competencia").asString()).isEqualTo(hoje.plusMonths(2).toString());
        assertThat(todas.get(0).get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(todas.get(1).get("situacao").asString()).isEqualTo("CANCELADA");

        // Pagar uma cobrança que não é a última não gera nada.
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where contratacao_id = ?::uuid", Integer.class,
                contratacao.get("id").asString())).isEqualTo(3);
        exigirSeguinteAberta(aluno);
    }

    @Test
    void pausarRetomarEParcelaUnica() throws Exception {
        UUID aluno = aluno();
        JsonNode contratacao = contratarHoje(aluno, plano("Plano da pausa", 10000, "MENSAL"));
        String id = contratacao.get("id").asString();
        JsonNode primeira = cobrancas(aluno).get(0);

        JsonNode pausada = api.post("/contratacoes/" + id + "/pausar", admin, Map.of("versao", contratacao.get("versao").asLong()), 200);
        assertThat(pausada.get("situacao").asString()).isEqualTo("PAUSADA");
        api.post("/contratacoes/" + id + "/pausar", admin, Map.of("versao", 999), 200);
        assertThat(auditorias("CONTRATACAO_PAUSADA", id)).isEqualTo(1);

        // Pausada: pagar a última não gera a seguinte.
        baixar(primeira, hoje, 200);
        assertThat(cobrancas(aluno)).hasSize(1);

        JsonNode retomada = api.post("/contratacoes/" + id + "/retomar", admin, Map.of("versao", pausada.get("versao").asLong()), 200);
        assertThat(retomada.get("situacao").asString()).isEqualTo("ATIVA");
        // A primeira (paga) cobre o mês: retomar não gera dentro dele, e a rotina segue pela grade.
        assertThat(cobrancas(aluno)).hasSize(1);
        gerarSeguinte();
        assertThat(cobrancas(aluno)).hasSize(2);
        exigirSeguinteAberta(aluno);
        api.post("/contratacoes/" + id + "/retomar", admin, Map.of("versao", 999), 200);
        assertThat(cobrancas(aluno)).hasSize(2);
        assertThat(auditorias("CONTRATACAO_RETOMADA", id)).isEqualTo(1);

        // Retomar com uma cobrança aberta já existente não cria outra.
        JsonNode aberta = api.post("/contratacoes/" + id + "/pausar", admin, Map.of("versao", retomada.get("versao").asLong()), 200);
        api.post("/contratacoes/" + id + "/retomar", admin, Map.of("versao", aberta.get("versao").asLong()), 200);
        assertThat(cobrancas(aluno)).hasSize(2);

        UUID unico = aluno();
        JsonNode parcela = contratarHoje(unico, plano("Plano único", 50000, "PARCELA_UNICA"));
        JsonNode cobranca = cobrancas(unico).get(0);
        baixar(cobranca, hoje, 200);
        assertThat(cobrancas(unico)).hasSize(1);
        assertThat(api.get("/alunos/" + unico + "/contratacoes", admin, 200).get(0).get("situacao").asString())
                .isEqualTo("ENCERRADA");
        assertThat(parcela.get("periodicidade").asString()).isEqualTo("PARCELA_UNICA");
    }

    // ---- retomar não sobrepõe período pago ----

    private JsonNode pausar(JsonNode contratacao) throws Exception {
        return api.post("/contratacoes/" + contratacao.get("id").asString() + "/pausar", admin,
                Map.of("versao", contratacao.get("versao").asLong()), 200);
    }

    private JsonNode retomar(JsonNode pausada) throws Exception {
        return api.post("/contratacoes/" + pausada.get("id").asString() + "/retomar", admin,
                Map.of("versao", pausada.get("versao").asLong()), 200);
    }

    /** As competências das cobranças do aluno, da mais nova para a mais antiga, em texto ISO. */
    private List<String> competencias(UUID aluno) throws Exception {
        List<String> lista = new ArrayList<>();
        cobrancas(aluno).forEach(c -> lista.add(c.get("competencia").asString()));
        return lista;
    }

    /** Invariante depois da rotina: contratação ATIVA e recorrente sem pagamento adiantado tem a cobrança de maior competência ABERTA. */
    private void exigirSeguinteAberta(UUID aluno) throws Exception {
        JsonNode maior = cobrancas(aluno).get(0);
        assertThat(maior.get("situacao").asString()).as("a de maior competência (%s) deve estar ABERTA",
                maior.get("competencia").asString()).isEqualTo("ABERTA");
    }

    private JsonNode contratacaoDe(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/contratacoes", admin, 200).get(0);
    }

    /** Início nos dias 29 a 31 cai no fim de fevereiro e muda o dia da grade: estes cenários são sobre pausar e retomar. */
    private static LocalDate semCorteDeFimDeMes(LocalDate dia) {
        return dia.getDayOfMonth() > 28 ? dia.withDayOfMonth(28) : dia;
    }

    private LocalDate ancoraDe(JsonNode contratacao) {
        return jdbc.queryForObject("select ancora from contratacao_aluno where id = ?::uuid", LocalDate.class,
                contratacao.get("id").asString());
    }

    @Test
    void retomarTrimestralPagoPulaParaOFimDoPeriodoPagoSemDuplicarNemCobrarOsMesesPausados() throws Exception {
        UUID aluno = aluno();
        // O cenário do treinador: início em 1/10, paga a 1ª, pausa em 15/10 e retoma em 1/11 (aqui: início há 31 dias).
        LocalDate inicio = semCorteDeFimDeMes(hoje.minusDays(31));
        LocalDate seguinte = inicio.plusMonths(3);
        JsonNode contratacao = contratar(aluno, plano("Plano trimestral da retomada", 30000, "TRIMESTRAL"), inicio, 10);
        // A 1ª já venceu: contratar gera a seguinte (aberta), sem esperar o pagamento.
        assertThat(competencias(aluno)).containsExactly(seguinte.toString(), inicio.toString());
        baixar(porCompetencia(aluno, inicio), hoje, 200);
        assertThat(competencias(aluno)).containsExactly(seguinte.toString(), inicio.toString());

        JsonNode pausada = pausar(contratacao);
        JsonNode retomada = retomar(pausada);
        assertThat(retomada.get("situacao").asString()).isEqualTo("ATIVA");

        // A âncora vai para o dia seguinte ao fim do período da última não cancelada (a aberta `seguinte`), não para hoje.
        assertThat(ancoraDe(contratacao)).isEqualTo(seguinte.plusMonths(3));
        assertThat(competencias(aluno)).as("exatamente uma de %s e nenhuma nos meses parados", seguinte)
                .containsExactly(seguinte.toString(), inicio.toString());
        for (int meses = 1; meses <= 2; meses++) {
            assertThat(competencias(aluno)).doesNotContain(inicio.plusMonths(meses).toString());
        }
        assertThat(competencias(aluno)).doesNotContain(hoje.toString(), hoje.plusMonths(1).toString());
        JsonNode aberta = porCompetencia(aluno, seguinte);
        assertThat(aberta.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(aberta.get("vencimento").asString()).isEqualTo(CalendarioDeCobranca.vencimento(seguinte, 10, null).toString());
        assertThat(LocalDate.parse(aberta.get("vencimento").asString())).isAfterOrEqualTo(seguinte);
        assertThat(porCompetencia(aluno, inicio).get("situacao").asString()).isEqualTo("PAGA");

        // Repetir não muda nada; e a seguinte, depois de paga, continua a grade a partir da nova âncora.
        retomar(retomada);
        assertThat(competencias(aluno)).hasSize(2);
        assertThat(auditorias("CONTRATACAO_RETOMADA", contratacao.get("id").asString())).isEqualTo(1);
        baixar(porCompetencia(aluno, seguinte), hoje, 200);
        assertThat(competencias(aluno)).hasSize(2);
        gerarAte(seguinte.plusMonths(3));
        assertThat(competencias(aluno)).containsExactly(seguinte.plusMonths(3).toString(), seguinte.toString(), inicio.toString());
        exigirSeguinteAberta(aluno);
    }

    @Test
    void retomarComAAbertaCanceladaAntesDaPausaMantemOPisoEAUnicidadeDaCompetencia() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusDays(31);
        LocalDate pulada = inicio.plusMonths(3);
        LocalDate seguinte = inicio.plusMonths(6);
        JsonNode contratacao = contratar(aluno, plano("Plano trimestral do pulo", 30000, "TRIMESTRAL"), inicio, 10);
        baixar(porCompetencia(aluno, inicio), hoje, 200);
        // Cancelar a aberta (pular o período) não gera nada; a rotina gera a seguinte: pulada CANCELADA e inicio+6 meses ABERTA.
        motivo("/cobrancas/" + porCompetencia(aluno, pulada).get("id").asString() + "/cancelar", porCompetencia(aluno, pulada), 200);
        assertThat(competencias(aluno)).containsExactly(pulada.toString(), inicio.toString());
        gerarAte(seguinte);
        assertThat(competencias(aluno)).containsExactly(seguinte.toString(), pulada.toString(), inicio.toString());

        retomar(pausar(contratacao));

        // Piso = fim do período da aberta `seguinte` (a última não cancelada); a pulada continua ocupando a competência e
        // nada nasce dentro de período pago ou aberto.
        // A grade é sempre contada da âncora original (inicio + k·período), nunca encadeada a partir de `seguinte`: com início
        // no dia 31, `seguinte.plusMonths(3)` partiria do dia 30 já cortado e erraria um dia.
        assertThat(ancoraDe(contratacao)).isEqualTo(inicio.plusMonths(9));
        assertThat(competencias(aluno)).containsExactly(seguinte.toString(), pulada.toString(), inicio.toString());
        assertThat(porCompetencia(aluno, pulada).get("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(porCompetencia(aluno, seguinte).get("situacao").asString()).isEqualTo("ABERTA");
    }

    @Test
    void retomarSemAbertaComACanceladaOcupandoOPisoGeraAProximaDaGrade() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = semCorteDeFimDeMes(hoje.minusDays(31));
        LocalDate pulada = inicio.plusMonths(3);
        LocalDate seguinte = inicio.plusMonths(6);
        JsonNode contratacao = contratar(aluno, plano("Plano trimestral cancelado pausado", 30000, "TRIMESTRAL"), inicio, 10);
        baixar(porCompetencia(aluno, inicio), hoje, 200);
        JsonNode pausada = pausar(contratacao);
        // Pausada, cancelar a aberta não gera nada: ao retomar, não há aberta e a rotina precisa gerar uma.
        motivo("/cobrancas/" + porCompetencia(aluno, pulada).get("id").asString() + "/cancelar", porCompetencia(aluno, pulada), 200);
        assertThat(competencias(aluno)).containsExactly(pulada.toString(), inicio.toString());

        retomar(pausada);

        // max(hoje, fim do pago) = `pulada`, mas ela já existe (cancelada, ainda ocupa): vem a seguinte, nunca dentro do período pago.
        assertThat(ancoraDe(contratacao)).isEqualTo(pulada);
        assertThat(competencias(aluno)).containsExactly(pulada.toString(), inicio.toString());
        gerarAte(seguinte);
        assertThat(competencias(aluno)).containsExactly(seguinte.toString(), pulada.toString(), inicio.toString());
        JsonNode nova = porCompetencia(aluno, seguinte);
        assertThat(nova.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(nova.get("vencimento").asString()).isEqualTo(CalendarioDeCobranca.vencimento(seguinte, 10, null).toString());
        assertThat(porCompetencia(aluno, pulada).get("situacao").asString()).isEqualTo("CANCELADA");
    }

    /**
     * A montagem comum do par estornada x contestada: trimestral que começou em "1/10" (há 31 dias), pausada em "15/10" com a
     * 1ª paga e a seguinte (que nasceu ao contratar, porque a 1ª já venceu) cancelada: sem aberta cobrindo período, só a
     * situação final da 1ª decide a retomada em "1/11", que é hoje. A situação da 1ª é aplicada pelo teste; a retomada e a
     * conferência também.
     */
    private record PagaEPausada(UUID aluno, JsonNode contratacao, JsonNode pausada, JsonNode paga, LocalDate inicio) { }

    private PagaEPausada trimestralPagaEPausada() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusDays(31);
        JsonNode contratacao = contratar(aluno, plano("Plano trimestral do período coberto", 30000, "TRIMESTRAL"), inicio, 10);
        JsonNode pausada = pausar(contratacao);
        JsonNode paga = baixar(porCompetencia(aluno, inicio), hoje, 200);
        JsonNode seguinte = porCompetencia(aluno, inicio.plusMonths(3));
        motivo("/cobrancas/" + seguinte.get("id").asString() + "/cancelar", seguinte, 200);
        assertThat(competencias(aluno)).containsExactly(inicio.plusMonths(3).toString(), inicio.toString());
        return new PagaEPausada(aluno, contratacao, pausada, paga, inicio);
    }

    @Test
    void retomarComAPrimeiraEstornadaNaoRespeitaOPeriodoEstornadoEComecaHoje() throws Exception {
        PagaEPausada m = trimestralPagaEPausada();
        estornar(m.aluno(), m.paga());

        retomar(m.pausada());

        // O dinheiro voltou: o período estornado não cobre nada. A âncora é a retomada (1/11) e a ESTORNADA segue ocupando a
        // competência dela (sem duplicar); a rotina continua da grade da nova âncora, depois da competência cancelada.
        assertThat(ancoraDe(m.contratacao())).isEqualTo(hoje);
        assertThat(competencias(m.aluno())).containsExactly(m.inicio().plusMonths(3).toString(), m.inicio().toString());
        assertThat(porCompetencia(m.aluno(), m.inicio()).get("situacao").asString()).isEqualTo("ESTORNADA");
        gerarAte(hoje.plusMonths(3));
        JsonNode nova = porCompetencia(m.aluno(), hoje.plusMonths(3));
        assertThat(nova.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(nova.get("vencimento").asString()).isEqualTo(CalendarioDeCobranca.vencimento(hoje.plusMonths(3), 10, null).toString());
        exigirSeguinteAberta(m.aluno());
    }

    @Test
    void retomarComAPrimeiraContestadaRespeitaOPeriodoPorqueContestadaCobre() throws Exception {
        PagaEPausada m = trimestralPagaEPausada();
        contestar(m.aluno(), m.paga());

        retomar(m.pausada());

        // Contestada ainda cobre o período ("1/10" a "31/12"): a âncora é "1/1" e a rotina gera depois dela, sem duplicar.
        LocalDate seguinte = m.inicio().plusMonths(3);
        assertThat(ancoraDe(m.contratacao())).isEqualTo(seguinte);
        assertThat(competencias(m.aluno())).containsExactly(seguinte.toString(), m.inicio().toString());
        assertThat(porCompetencia(m.aluno(), m.inicio()).get("situacao").asString()).isEqualTo("CONTESTADA");
        assertThat(porCompetencia(m.aluno(), seguinte).get("situacao").asString()).isEqualTo("CANCELADA");
        gerarAte(seguinte.plusMonths(3));
        assertThat(competencias(m.aluno())).containsExactly(seguinte.plusMonths(3).toString(), seguinte.toString(),
                m.inicio().toString());
        assertThat(porCompetencia(m.aluno(), seguinte.plusMonths(3)).get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(competencias(m.aluno())).doesNotHaveDuplicates().doesNotContain(hoje.toString());
        exigirSeguinteAberta(m.aluno());
    }

    @Test
    void retomarMensalSemNenhumaPagaContinuaGerandoAPartirDeHoje() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = hoje.minusMonths(2);
        JsonNode contratacao = contratar(aluno, plano("Plano mensal sem paga", 10000, "MENSAL"), inicio, hoje.getDayOfMonth());
        // Dois meses sem pagar: contratar já gerou as três (início, +1 mês e hoje), todas abertas.
        assertThat(competencias(aluno)).hasSize(3);
        JsonNode pausada = pausar(contratacao);
        for (JsonNode c : cobrancas(aluno)) {
            motivo("/cobrancas/" + c.get("id").asString() + "/cancelar", c, 200);
        }

        retomar(pausada);

        // Sem cobrança que cubra período, a âncora é hoje; a competência de hoje já existe (cancelada, ocupa) e a rotina
        // segue da grade, sem buraco nem repetição.
        assertThat(ancoraDe(contratacao)).isEqualTo(hoje);
        assertThat(competencias(aluno)).hasSize(3);
        gerarAte(hoje.plusMonths(1));
        assertThat(competencias(aluno)).hasSize(4);
        JsonNode nova = cobrancas(aluno).get(0);
        assertThat(nova.get("competencia").asString()).isEqualTo(hoje.plusMonths(1).toString());
        assertThat(nova.get("situacao").asString()).isEqualTo("ABERTA");
        assertThat(nova.get("vencimento").asString()).isEqualTo(hoje.plusMonths(1).toString());
    }

    @Test
    void retomarComAAbertaNaoGeraCobrancaNoMesmoPeriodoDaAberta() throws Exception {
        UUID aluno = aluno();
        // Início há um mês e 5 dias: a 2ª competência (aberta) já passou, como 10/02 retomado em 15/02.
        LocalDate inicio = hoje.minusMonths(1).minusDays(5);
        LocalDate aberta = inicio.plusMonths(1);
        JsonNode contratacao = contratar(aluno, plano("Plano mensal da retomada com aberta", 10000, "MENSAL"), inicio,
                hoje.getDayOfMonth());
        baixar(porCompetencia(aluno, inicio), hoje, 200);
        assertThat(competencias(aluno)).containsExactly(aberta.toString(), inicio.toString());

        retomar(pausar(contratacao));

        // Já existe a aberta: nada nasce, e a âncora vai para depois do período dela (não para hoje).
        assertThat(competencias(aluno)).containsExactly(aberta.toString(), inicio.toString());
        assertThat(ancoraDe(contratacao)).isEqualTo(inicio.plusMonths(2)); // sempre da âncora (31/10 + 2 meses = 31/12), não aberta + 1 mês (30/12)
        exigirSeguinteAberta(aluno);

        baixar(porCompetencia(aluno, aberta), hoje, 200);
        gerarAte(inicio.plusMonths(2));

        List<LocalDate> ordem = new ArrayList<>();
        competencias(aluno).forEach(c -> ordem.add(0, LocalDate.parse(c)));
        assertThat(ordem).containsExactly(inicio, aberta, inicio.plusMonths(2));
        for (int i = 0; i < ordem.size(); i++) {
            for (int j = i + 1; j < ordem.size(); j++) {
                assertThat(ordem.get(j)).as("%s não pode cair dentro do período de %s", ordem.get(j), ordem.get(i))
                        .isAfterOrEqualTo(ordem.get(i).plusMonths(1));
            }
        }
        exigirSeguinteAberta(aluno);
    }

    @Test
    void contratacaoAtivaFicaComCobrancaFuturaDepoisDaRotinaMesmoDesfazendoBaixaAntigaEPausando() throws Exception {
        UUID aluno = aluno();
        // jan, fev e mar são as três primeiras competências; mar cai em hoje.
        LocalDate jan = hoje.minusMonths(2);
        LocalDate fev = jan.plusMonths(1);
        LocalDate mar = jan.plusMonths(2);
        JsonNode contratacao = contratar(aluno, plano("Plano mensal da sequência torta", 10000, "MENSAL"), jan,
                hoje.getDayOfMonth());
        baixar(porCompetencia(aluno, jan), hoje, 200);
        baixar(porCompetencia(aluno, fev), hoje, 200);
        assertThat(competencias(aluno)).containsExactly(mar.toString(), fev.toString(), jan.toString());

        // Desfaz a baixa de jan: abertas jan e mar. Pausa e paga mar (pausada não gera).
        motivo("/cobrancas/" + porCompetencia(aluno, jan).get("id").asString() + "/desfazer-baixa",
                porCompetencia(aluno, jan), 200);
        JsonNode pausada = pausar(contratacao);
        baixar(porCompetencia(aluno, mar), hoje, 200);
        assertThat(competencias(aluno)).hasSize(3);

        // Retomar e pagar jan: pagar não gera nada; a rotina é que deixa uma aberta depois da de maior competência.
        retomar(pausada);
        baixar(porCompetencia(aluno, jan), hoje, 200);
        assertThat(competencias(aluno)).hasSize(3);
        gerarSeguinte();

        assertThat(contratacaoDe(aluno).get("situacao").asString()).isEqualTo("ATIVA");
        exigirSeguinteAberta(aluno);
        JsonNode maior = cobrancas(aluno).get(0);
        assertThat(LocalDate.parse(maior.get("competencia").asString())).isAfter(mar);
        assertThat(competencias(aluno)).doesNotHaveDuplicates();
    }

    @Test
    void parcelaUnicaPagaNaoSeDesfazEACanceladaEncerraAContratacao() throws Exception {
        UUID aluno = aluno();
        JsonNode plano = plano("Plano único do desfazer", 50000, "PARCELA_UNICA");
        contratarHoje(aluno, plano);
        JsonNode paga = baixar(cobrancas(aluno).get(0), hoje, 200);
        assertThat(contratacaoDe(aluno).get("situacao").asString()).isEqualTo("ENCERRADA");

        JsonNode erro = motivo("/cobrancas/" + paga.get("id").asString() + "/desfazer-baixa", paga, 409);
        assertThat(codigo(erro)).isEqualTo("PARCELA_UNICA_ENCERRADA");
        assertThat(cobrancas(aluno).get(0).get("situacao").asString()).isEqualTo("PAGA");
        assertThat(contratacaoDe(aluno).get("situacao").asString()).isEqualTo("ENCERRADA");

        // Cancelar a única cobrança encerra a contratação e libera uma nova (antes ficava ATIVA para sempre).
        UUID outro = aluno();
        contratarHoje(outro, plano);
        JsonNode unica = cobrancas(outro).get(0);
        motivo("/cobrancas/" + unica.get("id").asString() + "/cancelar", unica, 200);
        assertThat(contratacaoDe(outro).get("situacao").asString()).isEqualTo("ENCERRADA");
        assertThat(cobrancas(outro)).hasSize(1);
        JsonNode nova = contratarHoje(outro, plano);
        assertThat(nova.get("situacao").asString()).isEqualTo("ATIVA");
    }

    @Test
    void respostasDeCriacaoTrazemCriadoEm() throws Exception {
        JsonNode plano = plano("Plano do criadoEm", 10000, "MENSAL");
        assertThat(nulo(plano.get("criadoEm"))).as("plano").isFalse();
        JsonNode contratacao = contratarHoje(aluno(), plano);
        assertThat(nulo(contratacao.get("criadoEm"))).as("contratação").isFalse();
        JsonNode lancamento = api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Material",
                "valorCentavos", 100, "tipo", "SAIDA"), 200);
        assertThat(nulo(lancamento.get("criadoEm"))).as("lançamento").isFalse();
    }

    @Test
    void competenciasSeguemAAncoraEODia31VaiAoUltimoDiaDoMes() throws Exception {
        UUID aluno = aluno();
        LocalDate inicio = LocalDate.of(hoje.getYear() - 1, 1, 31);
        contratar(aluno, plano("Plano do fim de mês", 10000, "MENSAL"), inicio, 31);
        // Contratar gera cada mês até hoje, pagos ou não.
        JsonNode todas = cobrancas(aluno);
        assertThat(todas.size()).isGreaterThanOrEqualTo(12);
        for (int n = 0; n < 4; n++) {
            LocalDate competencia = inicio.plusMonths(n);
            JsonNode c = porCompetencia(aluno, competencia);
            // O dia 31 em mês curto vai para o último dia (28/29 em fevereiro, 30 em abril), sem encadear datas.
            assertThat(c.get("vencimento").asString()).isEqualTo(YearMonth.from(competencia).atEndOfMonth().toString());
        }
        assertThat(porCompetencia(aluno, LocalDate.of(inicio.getYear(), 3, 31))).isNotNull();
        assertThat(porCompetencia(aluno, LocalDate.of(inicio.getYear(), 4, 30)).get("vencimento").asString())
                .isEqualTo(LocalDate.of(inicio.getYear(), 4, 30).toString());
        exigirSeguinteAberta(aluno);
    }

    // ---- aluno que sai ----

    @Test
    void alunoQueSaiEncerraAContratacaoECancelaAsAbertas() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano de quem sai", 10000, "MENSAL"));
        baixar(cobrancas(aluno).get(0), hoje, 200);
        gerarSeguinte();
        assertThat(cobrancas(aluno)).hasSize(2);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode depois = cobrancas(aluno);
        assertThat(depois.get(0).get("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(depois.get(0).get("motivo").asString()).isEqualTo("Aluno saiu da consultoria.");
        assertThat(depois.get(1).get("situacao").asString()).isEqualTo("PAGA");
        assertThat(api.get("/alunos/" + aluno + "/contratacoes", admin, 200).get(0).get("situacao").asString())
                .isEqualTo("ENCERRADA");

        // Reativado, pode contratar de novo.
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", true), 200);
        contratarHoje(aluno, plano("Plano de volta", 10000, "MENSAL"));
        assertThat(cobrancas(aluno)).hasSize(3);

        // O desativar em lote faz o mesmo.
        UUID outro = aluno();
        contratarHoje(outro, plano("Plano do lote", 10000, "MENSAL"));
        api.post("/alunos/lote/desativar", admin, Map.of("alunoIds", List.of(outro)), 200);
        assertThat(cobrancas(outro).get(0).get("situacao").asString()).isEqualTo("CANCELADA");
        assertThat(api.get("/alunos/" + outro + "/contratacoes", admin, 200).get(0).get("situacao").asString())
                .isEqualTo("ENCERRADA");
    }

    @Test
    void alunoInativoAceitaSoBaixaManualEDesfazerEAnonimizadoNada() throws Exception {
        String nome = "Rita Fictícia Que Saiu";
        UUID aluno = api.criarAluno(admin, nome);
        JsonNode contratacao = contratarHoje(aluno, plano("Plano de quem saiu", 10000, "MENSAL"));
        JsonNode primeira = cobrancas(aluno).get(0);
        JsonNode paga = baixar(primeira, hoje, 200);
        String id = paga.get("id").asString();

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        // Inativo: a baixa manual e o desfazer valem (o dinheiro que ele deve ou pagou continua sendo registrado)...
        JsonNode reaberta = motivo("/cobrancas/" + id + "/desfazer-baixa", paga, 200);
        assertThat(reaberta.get("situacao").asString()).isEqualTo("ABERTA");
        JsonNode repaga = baixar(reaberta, hoje, 200);
        assertThat(repaga.get("situacao").asString()).isEqualTo("PAGA");
        // ...mas contestar, estornar e mexer na contratação seguem recusados.
        assertThat(codigo(motivo("/cobrancas/" + id + "/contestar", repaga, 409))).isEqualTo("ALUNO_INATIVO");
        assertThat(codigo(motivo("/cobrancas/" + id + "/estornar", repaga, 409))).isEqualTo("ALUNO_INATIVO");
        assertThat(codigo(api.post("/contratacoes/" + contratacao.get("id").asString() + "/pausar", admin,
                Map.of("versao", 0), 409))).isEqualTo("ALUNO_INATIVO");
        assertThat(porCompetencia(aluno, hoje).get("situacao").asString()).isEqualTo("PAGA");

        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        assertThat(codigo(motivo("/cobrancas/" + id + "/desfazer-baixa", repaga, 409))).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(codigo(baixar(repaga, hoje, 409))).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(porCompetencia(aluno, hoje).get("situacao").asString()).isEqualTo("PAGA");
        assertThat(api.get("/financeiro/inadimplentes", admin, 200).get("itens")).isEmpty();
    }

    @Test
    void alunoQueExcluiAPropriaContaEncerraAContratacaoEApagaOTextoLivre() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano de quem exclui a conta", 10000, "MENSAL"));
        JsonNode primeira = cobrancas(aluno).get(0);
        api.post("/cobrancas/" + primeira.get("id").asString() + "/baixa-manual", admin, Map.of("data", hoje.toString(),
                "forma", "OUTRO", "observacao", "Observação fictícia", "versao", primeira.get("versao").asLong()), 200);
        gerarSeguinte();
        JsonNode segunda = cobrancas(aluno).get(0);
        assertThat(segunda.get("situacao").asString()).isEqualTo("ABERTA");

        JsonNode login = api.convidarEEntrar(admin, aluno);
        api.post("/aluno/conta/excluir", login, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);

        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid and situacao <> 'ENCERRADA'",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?::uuid and situacao = 'ABERTA'",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?::uuid and (observacao is not null or motivo is not null)",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?::uuid and situacao = 'PAGA'",
                Integer.class, aluno.toString())).isEqualTo(1);
    }

    @Test
    void exportacaoTrazOFinanceiroEAnonimizarApagaOTextoLivreMasMantemOsValores() throws Exception {
        String nome = "Joana Fictícia Financeira";
        UUID aluno = api.criarAluno(admin, nome);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("planoComercialId", plano("Plano exportado", 10000, "MENSAL").get("id").asString());
        corpo.put("valorCentavos", 9000);
        corpo.put("motivoValor", "Desconto fictício de amigo");
        corpo.put("inicio", hoje.toString());
        corpo.put("diaVencimento", hoje.getDayOfMonth());
        api.post("/alunos/" + aluno + "/contratacoes", admin, corpo, 200);
        JsonNode primeira = cobrancas(aluno).get(0);
        api.post("/cobrancas/" + primeira.get("id").asString() + "/baixa-manual", admin, Map.of("data", hoje.toString(),
                "forma", "TRANSFERENCIA", "observacao", "Observação fictícia da baixa", "versao", primeira.get("versao").asLong()), 200);

        JsonNode dados = api.get("/alunos/" + aluno + "/exportacao", admin, 200);
        JsonNode financeiro = dados.get("financeiro");
        assertThat(financeiro.get("contratacoes")).hasSize(1);
        assertThat(financeiro.get("contratacoes").get(0).get("motivoValor").asString()).isEqualTo("Desconto fictício de amigo");
        assertThat(financeiro.get("cobrancas")).hasSize(1);
        assertThat(financeiro.get("cobrancas").valueStream().map(c -> c.path("observacao").asString()))
                .contains("Observação fictícia da baixa");
        assertThat(dados.get("secoesOmitidas").valueStream().map(JsonNode::asString)).doesNotContain("financeiro");

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);

        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid and motivo_valor is not null",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?::uuid and (observacao is not null or motivo is not null)",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select sum(valor_centavos) from cobranca_aluno where aluno_id = ?::uuid and situacao = 'PAGA'",
                Long.class, aluno.toString())).isEqualTo(9000L);
        assertThat(jdbc.queryForObject("select count(*) from contratacao_aluno where aluno_id = ?::uuid and situacao <> 'ENCERRADA'",
                Integer.class, aluno.toString())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?::uuid and situacao = 'ABERTA'",
                Integer.class, aluno.toString())).isZero();
    }

    @Test
    void membroSemFinanceiroLerNaoLeOFinanceiroNaExportacao() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano oculto", 10000, "MENSAL"));
        JsonNode minimo = membro("Exportador sem financeiro", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        JsonNode dados = api.get("/alunos/" + aluno + "/exportacao", minimo, 200);
        assertThat(dados.has("financeiro")).isFalse();
        assertThat(dados.get("secoesOmitidas").valueStream().map(JsonNode::asString)).contains("financeiro");
    }

    // ---- números e painel ----

    @Test
    void consultoriaSemCobrancaNenhumaTemZeroNoQueEVazioENuloNoQueNaoTemBase() throws Exception {
        JsonNode vazio = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(vazio.get("meses")).hasSize(6);
        // Consulta válida e vazia: 0 (classe a), nunca nulo.
        for (JsonNode mes : vazio.get("meses")) {
            assertThat(zero(mes.get("recebidoCentavos"))).isTrue();
        }
        assertThat(vazio.get("meses").get(5).get("parcial").asBoolean()).isTrue();
        assertThat(vazio.get("meses").get(0).get("parcial").asBoolean()).isFalse();
        assertThat(zero(vazio.get("previstoCentavos"))).isTrue();
        assertThat(zero(vazio.get("receitaRecorrenteMensalCentavos"))).isTrue();
        // Sem cobrança cobrada não há base para o percentual: segue nulo (classe b).
        assertThat(nulo(vazio.get("inadimplenciaPercentual"))).isTrue();
        assertThat(api.get("/financeiro/numeros?meses=12", admin, 200).get("meses")).hasSize(12);
        api.get("/financeiro/numeros?meses=7", admin, 400);

        JsonNode painel = api.get("/financeiro/painel", admin, 200);
        assertThat(painel.get("serie")).hasSize(6);
        JsonNode cartoes = painel.get("cartoes");
        assertThat(zero(cartoes.get("recebidoCentavos"))).isTrue();
        assertThat(zero(cartoes.get("aReceberCentavos"))).isTrue();
        assertThat(zero(cartoes.get("venceuNoPeriodo").get("valorCentavos"))).isTrue();
        assertThat(zero(cartoes.get("receitaRecorrenteMensalCentavos"))).isTrue();
        assertThat(zero(cartoes.get("alunosPagantes"))).isTrue();
        // Sem pagante não há média (classe d, sem base): nulo.
        assertThat(nulo(cartoes.get("valorMedioPorAlunoCentavos"))).isTrue();
        assertThat(zero(painel.get("inadimplencia").get("cobradoCentavos"))).isTrue();
        assertThat(zero(painel.get("inadimplencia").get("vencidoCentavos"))).isTrue();
        assertThat(nulo(painel.get("inadimplencia").get("percentual"))).isTrue();
        assertThat(zero(painel.get("proximosRecebimentos").get("em7Dias").get("valorCentavos"))).isTrue();
        assertThat(zero(painel.get("proximosRecebimentos").get("em30Dias").get("valorCentavos"))).isTrue();
        assertThat(zero(api.get("/financeiro/inadimplentes", admin, 200).get("valorTotalCentavos"))).isTrue();
        assertThat(cartoes.get("venceuNoPeriodo").get("cobrancas").asLong()).isZero();
        // Série: recebido 0 em todos os meses até o corrente; previsto 0 só no corrente, nulo nos meses encerrados.
        for (int i = 0; i < 6; i++) {
            assertThat(zero(painel.get("serie").get(i).get("recebidoCentavos"))).as("recebido do mês %d", i).isTrue();
        }
        assertThat(zero(painel.get("serie").get(5).get("previstoCentavos"))).isTrue();
        assertThat(nulo(painel.get("serie").get(0).get("previstoCentavos"))).isTrue();
        assertThat(zero(painel.get("resultadoDoMes").get("recebidoCentavos"))).isTrue();
        // Mês corrente válido, sem lançamento nem pagamento: o resultado é um número (0), não nulo.
        assertThat(zero(painel.get("resultadoDoMes").get("resultadoCentavos"))).isTrue();
        assertThat(zero(painel.get("serie").get(5).get("resultadoCentavos"))).isTrue();
        assertThat(zero(painel.get("movimentoDeAlunos").get(5).get("contratacoesNovas"))).isTrue();
        assertThat(zero(painel.get("movimentoDeAlunos").get(5).get("contratacoesEncerradas"))).isTrue();
        // O bruto do líquido herda o recebido: 0 (número); o líquido segue indisponível.
        assertThat(zero(painel.get("liquido").get("brutoCentavos"))).isTrue();
        assertThat(painel.get("liquido").get("disponivel").asBoolean()).isFalse();
        assertThat(painel.get("resultadoDoMes").get("rotulo").asString()).isEqualTo(FinanceiroService.ROTULO_RESULTADO);
        assertThat(painel.get("porForma")).isEmpty();
        assertThat(painel.get("somenteMeus").asBoolean()).isFalse();

        // Mês sem lançamento: da criação da consultoria (hoje) até o corrente é R$ 0,00; os meses anteriores à criação e o
        // "Meus", que não cobre lançamento, seguem nulos.
        JsonNode semLancamento = painel.get("resultadoDoMes");
        assertThat(zero(semLancamento.get("entradasAvulsasCentavos"))).isTrue();
        assertThat(zero(semLancamento.get("saidasAvulsasCentavos"))).isTrue();
        assertThat(zero(semLancamento.get("recebidoCentavos"))).isTrue();
        JsonNode serieVazia = painel.get("serie");
        for (int i = 0; i < 5; i++) {
            assertThat(nulo(serieVazia.get(i).get("entradasAvulsasCentavos"))).isTrue();
            assertThat(nulo(serieVazia.get(i).get("saidasAvulsasCentavos"))).isTrue();
            assertThat(nulo(serieVazia.get(i).get("resultadoCentavos"))).isTrue();
        }
        assertThat(zero(serieVazia.get(5).get("entradasAvulsasCentavos"))).isTrue();
        assertThat(zero(serieVazia.get(5).get("saidasAvulsasCentavos"))).isTrue();
        JsonNode meusVazio = api.get("/financeiro/painel?meus=true", admin, 200);
        assertThat(nulo(meusVazio.get("resultadoDoMes").get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(meusVazio.get("serie").get(5).get("entradasAvulsasCentavos"))).isTrue();
        // Mês futuro segue sem dado (nulo), nunca zero.
        JsonNode futuro = api.get("/financeiro/painel?de=" + hoje + "&ate=" + hoje.plusMonths(2), admin, 200).get("serie");
        assertThat(nulo(futuro.get(futuro.size() - 1).get("entradasAvulsasCentavos"))).isTrue();
        assertThat(zero(futuro.get(0).get("entradasAvulsasCentavos"))).isTrue();
    }

    @Test
    void mesesAntesDaCriacaoDaConsultoriaSaemNulosEDaCriacaoEmDianteZero() throws Exception {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class,
                aluno().toString());
        YearMonth atual = YearMonth.from(hoje);
        YearMonth criacao = atual.minusMonths(3);
        // Meio do mês, meio-dia de Brasília: o mês da criação não muda com o fuso.
        Timestamp criadaEm = Timestamp.from(ZonedDateTime.of(criacao.getYear(), criacao.getMonthValue(), 15, 12, 0, 0, 0,
                Fuso.BRASILIA).toInstant());
        jdbc.update("update consultoria set criado_em = ? where id = ?", criadaEm, consultoria);

        JsonNode serie = api.get("/financeiro/painel", admin, 200).get("serie");
        assertThat(serie).hasSize(6);
        // Cinco e quatro meses atrás a consultoria não existia: sem dado, nunca zero.
        for (int i = 0; i < 2; i++) {
            assertThat(serie.get(i).get("mes").asString()).isEqualTo(atual.minusMonths(5L - i).toString());
            assertThat(nulo(serie.get(i).get("entradasAvulsasCentavos"))).isTrue();
            assertThat(nulo(serie.get(i).get("saidasAvulsasCentavos"))).isTrue();
            assertThat(nulo(serie.get(i).get("resultadoCentavos"))).isTrue();
        }
        // Do mês da criação até o corrente, sem lançamento, é R$ 0,00.
        assertThat(serie.get(2).get("mes").asString()).isEqualTo(criacao.toString());
        for (int i = 2; i < 6; i++) {
            assertThat(zero(serie.get(i).get("entradasAvulsasCentavos"))).isTrue();
            assertThat(zero(serie.get(i).get("saidasAvulsasCentavos"))).isTrue();
        }
        JsonNode resultado = api.get("/financeiro/painel", admin, 200).get("resultadoDoMes");
        assertThat(zero(resultado.get("entradasAvulsasCentavos"))).isTrue();
        assertThat(zero(resultado.get("saidasAvulsasCentavos"))).isTrue();
        // O "Meus" não cobre lançamento: nulo em todos os meses, antes e depois da criação.
        JsonNode meus = api.get("/financeiro/painel?meus=true", admin, 200).get("serie");
        assertThat(nulo(meus.get(0).get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(meus.get(5).get("entradasAvulsasCentavos"))).isTrue();
    }

    @Test
    void periodoTodoNoFuturoEPeriodoJaPassadoMantemOsNulosDaClasseB() throws Exception {
        // Período inteiro no futuro: não há o que ter recebido nem atrasado (nulo); o que vai vencer é uma consulta válida (0).
        JsonNode futuro = api.get("/financeiro/painel?de=" + hoje.plusMonths(1) + "&ate=" + hoje.plusMonths(2), admin, 200);
        JsonNode cartoes = futuro.get("cartoes");
        assertThat(nulo(cartoes.get("recebidoCentavos"))).isTrue();
        assertThat(nulo(cartoes.get("alunosPagantes"))).isTrue();
        assertThat(nulo(cartoes.get("valorMedioPorAlunoCentavos"))).isTrue();
        assertThat(nulo(cartoes.get("venceuNoPeriodo").get("valorCentavos"))).isTrue();
        assertThat(cartoes.get("venceuNoPeriodo").get("cobrancas").asLong()).isZero();
        assertThat(zero(cartoes.get("aReceberCentavos"))).isTrue();
        assertThat(zero(cartoes.get("receitaRecorrenteMensalCentavos"))).isTrue();
        assertThat(nulo(futuro.get("inadimplencia").get("cobradoCentavos"))).isTrue();
        assertThat(nulo(futuro.get("inadimplencia").get("vencidoCentavos"))).isTrue();
        assertThat(nulo(futuro.get("inadimplencia").get("percentual"))).isTrue();
        assertThat(futuro.get("porForma")).isEmpty();
        assertThat(futuro.get("porPlano")).isEmpty();
        assertThat(futuro.get("serie")).hasSize(2);
        for (JsonNode mes : futuro.get("serie")) {
            assertThat(nulo(mes.get("recebidoCentavos"))).isTrue();
            assertThat(zero(mes.get("previstoCentavos"))).isTrue();
            assertThat(nulo(mes.get("resultadoCentavos"))).isTrue();
        }

        // Período já passado: o que ainda vai vencer não existe (nulo); recebido e atraso são consultas válidas (0).
        JsonNode passado = api.get("/financeiro/painel?de=" + hoje.minusMonths(3) + "&ate=" + hoje.minusMonths(2), admin, 200);
        assertThat(nulo(passado.get("cartoes").get("aReceberCentavos"))).isTrue();
        assertThat(zero(passado.get("cartoes").get("recebidoCentavos"))).isTrue();
        assertThat(zero(passado.get("cartoes").get("alunosPagantes"))).isTrue();
        assertThat(zero(passado.get("cartoes").get("venceuNoPeriodo").get("valorCentavos"))).isTrue();
        assertThat(zero(passado.get("inadimplencia").get("cobradoCentavos"))).isTrue();
        assertThat(zero(passado.get("inadimplencia").get("vencidoCentavos"))).isTrue();
        for (JsonNode mes : passado.get("serie")) {
            assertThat(zero(mes.get("recebidoCentavos"))).isTrue();
            assertThat(nulo(mes.get("previstoCentavos"))).as("previsto de mês encerrado").isTrue();
        }
    }

    @Test
    void cartoesEmPeriodoMistoPassadoEFuturoSeguemARegraDoPlano() throws Exception {
        String periodo = "/financeiro/painel?de=" + hoje.minusMonths(1) + "&ate=" + hoje.plusMonths(1);

        // Sem nenhuma cobrança: o início já passou, então recebido, a receber e atraso são consultas válidas e vazias (0).
        JsonNode vazio = api.get(periodo, admin, 200);
        JsonNode c0 = vazio.get("cartoes");
        assertThat(zero(c0.get("recebidoCentavos"))).isTrue();
        assertThat(zero(c0.get("aReceberCentavos"))).isTrue();
        assertThat(zero(c0.get("venceuNoPeriodo").get("valorCentavos"))).isTrue();
        assertThat(zero(c0.get("alunosPagantes"))).isTrue();
        assertThat(nulo(c0.get("valorMedioPorAlunoCentavos"))).isTrue();
        assertThat(zero(vazio.get("inadimplencia").get("cobradoCentavos"))).isTrue();
        assertThat(zero(vazio.get("inadimplencia").get("vencidoCentavos"))).isTrue();
        assertThat(zero(vazio.get("liquido").get("brutoCentavos"))).isTrue();
        JsonNode s0 = vazio.get("serie");
        assertThat(s0).hasSize(3);
        assertThat(zero(s0.get(0).get("recebidoCentavos"))).isTrue();
        assertThat(nulo(s0.get(0).get("previstoCentavos"))).as("mês encerrado").isTrue();
        assertThat(zero(s0.get(1).get("recebidoCentavos"))).isTrue();
        assertThat(zero(s0.get(1).get("previstoCentavos"))).isTrue();
        assertThat(nulo(s0.get(2).get("recebidoCentavos"))).as("mês depois do corrente").isTrue();
        assertThat(zero(s0.get(2).get("previstoCentavos"))).isTrue();

        // Com uma paga hoje, uma aberta que vence hoje e uma vencida há dois dias (parcela única, sem a seguinte).
        UUID pago = aluno();
        UUID aberto = aluno();
        UUID atrasado = aluno();
        contratarHoje(pago, plano("Plano misto pago", 30000, "PARCELA_UNICA"));
        contratarHoje(aberto, plano("Plano misto aberto", 10000, "PARCELA_UNICA"));
        contratarHoje(atrasado, plano("Plano misto atrasado", 20000, "PARCELA_UNICA"));
        baixar(cobrancas(pago).get(0), hoje, 200);
        vencerHaDias(cobrancas(atrasado).get(0), 2);

        JsonNode painel = api.get(periodo, admin, 200);
        JsonNode c = painel.get("cartoes");
        assertThat(c.get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(c.get("aReceberCentavos").asLong()).isEqualTo(10000);
        assertThat(c.get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(20000);
        assertThat(c.get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(1);
        assertThat(c.get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(painel.get("inadimplencia").get("vencidoCentavos").asLong()).isEqualTo(20000);
        assertThat(painel.get("liquido").get("brutoCentavos").asLong()).isEqualTo(30000);
        assertThat(painel.get("serie").get(1).get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(painel.get("serie").get(1).get("previstoCentavos").asLong()).isEqualTo(10000);
        assertThat(nulo(painel.get("serie").get(2).get("recebidoCentavos"))).isTrue();
        assertThat(zero(painel.get("serie").get(2).get("previstoCentavos"))).isTrue();
    }

    @Test
    void resultadoSoExisteComOsTresComponentesEUmMesSemLancamentoContaComoNumero() throws Exception {
        UUID aluno = aluno();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class,
                aluno.toString());
        YearMonth atual = YearMonth.from(hoje);
        YearMonth criacao = atual.minusMonths(3);
        jdbc.update("update consultoria set criado_em = ? where id = ?", Timestamp.from(ZonedDateTime.of(criacao.getYear(),
                criacao.getMonthValue(), 15, 12, 0, 0, 0, Fuso.BRASILIA).toInstant()), consultoria);
        contratarHoje(aluno, plano("Plano da baixa retroativa", 10000, "MENSAL"));
        baixar(cobrancas(aluno).get(0), hoje, 200);
        // Baixa retroativa: o pagamento cai num mês anterior à criação da consultoria (entradas e saídas avulsas nulas ali).
        jdbc.update("update cobranca_aluno set pago_em = ?::date where aluno_id = ?::uuid and situacao = 'PAGA'",
                atual.minusMonths(5).atDay(10).toString(), aluno.toString());

        JsonNode serie = api.get("/financeiro/painel", admin, 200).get("serie");
        assertThat(serie.get(0).get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(nulo(serie.get(0).get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(serie.get(0).get("saidasAvulsasCentavos"))).isTrue();
        // Falta componente: o resultado é nulo, não o recebido somado como se fosse completo.
        assertThat(nulo(serie.get(0).get("resultadoCentavos"))).isTrue();
        assertThat(zero(serie.get(1).get("recebidoCentavos"))).isTrue();
        assertThat(nulo(serie.get(1).get("resultadoCentavos"))).isTrue();
        // Da criação ao mês corrente, sem lançamento: os três componentes existem e o resultado é um número (0).
        for (int i = 2; i < 6; i++) {
            assertThat(zero(serie.get(i).get("resultadoCentavos"))).as("resultado do mês %d", i).isTrue();
        }

        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Venda fictícia",
                "valorCentavos", 5000, "tipo", "ENTRADA"), 200);
        JsonNode comLancamento = api.get("/financeiro/painel", admin, 200);
        assertThat(comLancamento.get("serie").get(5).get("resultadoCentavos").asLong()).isEqualTo(5000);
        assertThat(comLancamento.get("resultadoDoMes").get("resultadoCentavos").asLong()).isEqualTo(5000);

        // Mês futuro: sem recebido, entradas e saídas, o resultado é nulo; o corrente do mesmo período segue número.
        JsonNode comFuturo = api.get("/financeiro/painel?de=" + hoje + "&ate=" + hoje.plusMonths(2), admin, 200).get("serie");
        assertThat(comFuturo.get(0).get("resultadoCentavos").asLong()).isEqualTo(5000);
        assertThat(nulo(comFuturo.get(comFuturo.size() - 1).get("resultadoCentavos"))).isTrue();

        // "Meus": há recebido, mas as avulsas não têm aluno; o resultado é nulo em qualquer mês.
        JsonNode meus = api.get("/financeiro/painel?meus=true", admin, 200);
        assertThat(meus.get("serie").get(0).get("recebidoCentavos").asLong()).isEqualTo(10000);
        for (JsonNode mes : meus.get("serie")) {
            assertThat(nulo(mes.get("resultadoCentavos"))).isTrue();
        }
        assertThat(nulo(meus.get("resultadoDoMes").get("resultadoCentavos"))).isTrue();
    }

    @Test
    void baixaManualNaoZeraASomaDasCobrancasJaGeradas() throws Exception {
        UUID alunoA = aluno();
        UUID alunoB = aluno();
        // Parcela única: a baixa não gera a seguinte, então as somas são exatas.
        contratarHoje(alunoA, plano("Plano A", 10000, "PARCELA_UNICA"));
        contratarHoje(alunoB, plano("Plano B", 20000, "PARCELA_UNICA"));
        assertThat(api.get("/financeiro/painel", admin, 200).get("cartoes").get("aReceberCentavos").asLong()).isEqualTo(30000);
        assertThat(api.get("/financeiro/numeros?meses=6", admin, 200).get("previstoCentavos").asLong()).isEqualTo(30000);

        baixar(cobrancas(alunoB).get(0), hoje, 200);
        JsonNode depoisDeB = api.get("/financeiro/painel", admin, 200);
        assertThat(depoisDeB.get("cartoes").get("aReceberCentavos").asLong()).isEqualTo(10000);
        assertThat(depoisDeB.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(20000);
        assertThat(depoisDeB.get("proximosRecebimentos").get("em7Dias").get("valorCentavos").asLong()).isEqualTo(10000);
        JsonNode numerosDepoisDeB = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(numerosDepoisDeB.get("previstoCentavos").asLong()).isEqualTo(10000);
        assertThat(numerosDepoisDeB.get("meses").get(5).get("recebidoCentavos").asLong()).isEqualTo(20000);

        // Quando a última aberta também é baixada, a soma esvazia: 0 de verdade (número), não nulo.
        baixar(cobrancas(alunoA).get(0), hoje, 200);
        JsonNode semAbertas = api.get("/financeiro/painel", admin, 200);
        assertThat(zero(semAbertas.get("cartoes").get("aReceberCentavos"))).isTrue();
        assertThat(semAbertas.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(zero(semAbertas.get("proximosRecebimentos").get("em7Dias").get("valorCentavos"))).isTrue();
        assertThat(zero(api.get("/financeiro/numeros?meses=6", admin, 200).get("previstoCentavos"))).isTrue();
    }

    @Test
    void oZeroDeUmaConsultoriaNaoVemDeOutra() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano com dado", 10000, "MENSAL"));
        baixar(cobrancas(aluno).get(0), hoje, 200);
        gerarSeguinte();
        JsonNode comDado = api.get("/financeiro/painel", admin, 200);
        assertThat(comDado.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(api.get("/financeiro/numeros?meses=6", admin, 200).get("previstoCentavos").asLong()).isPositive();

        // A outra consultoria não tem nada: tudo o que é consulta válida e vazia é 0, nenhum valor emprestado da primeira.
        JsonNode outro = api.novoTreinador();
        JsonNode painel = api.get("/financeiro/painel", outro, 200);
        JsonNode cartoes = painel.get("cartoes");
        assertThat(zero(cartoes.get("recebidoCentavos"))).isTrue();
        assertThat(zero(cartoes.get("aReceberCentavos"))).isTrue();
        assertThat(zero(cartoes.get("venceuNoPeriodo").get("valorCentavos"))).isTrue();
        assertThat(zero(cartoes.get("receitaRecorrenteMensalCentavos"))).isTrue();
        assertThat(zero(cartoes.get("alunosPagantes"))).isTrue();
        assertThat(painel.get("porForma")).isEmpty();
        assertThat(painel.get("porPlano")).isEmpty();
        JsonNode numeros = api.get("/financeiro/numeros?meses=6", outro, 200);
        assertThat(zero(numeros.get("previstoCentavos"))).isTrue();
        assertThat(zero(numeros.get("receitaRecorrenteMensalCentavos"))).isTrue();
        assertThat(zero(numeros.get("meses").get(5).get("recebidoCentavos"))).isTrue();
        assertThat(zero(api.get("/financeiro/inadimplentes", outro, 200).get("valorTotalCentavos"))).isTrue();
    }

    @Test
    void avisoDeHistoricoParcialSoInformaENaoMudaValorNemPermissao() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do aviso", 10000, "MENSAL"));
        baixar(cobrancas(aluno).get(0), hoje, 200);
        JsonNode outro = api.novoTreinador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class,
                aluno.toString());

        String campo = "historicoFinanceiroParcial";
        JsonNode painelSem = api.get("/financeiro/painel", admin, 200);
        JsonNode numerosSem = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(painelSem.get(campo).isBoolean()).isTrue();
        assertThat(painelSem.get(campo).asBoolean()).isFalse();
        assertThat(numerosSem.get(campo).asBoolean()).isFalse();

        jdbc.update("update consultoria set historico_financeiro_parcial = true where id = ?", consultoria);
        JsonNode painelCom = api.get("/financeiro/painel", admin, 200);
        JsonNode numerosCom = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(painelCom.get(campo).asBoolean()).isTrue();
        assertThat(numerosCom.get(campo).asBoolean()).isTrue();
        assertThat(api.get("/financeiro/painel?meus=true", admin, 200).get(campo).asBoolean()).isTrue();
        // Só o campo muda: nenhum valor, fórmula ou período.
        assertThat(semOCampo(painelCom, campo)).isEqualTo(semOCampo(painelSem, campo));
        assertThat(semOCampo(numerosCom, campo)).isEqualTo(semOCampo(numerosSem, campo));

        // A outra consultoria não recebe o aviso.
        assertThat(api.get("/financeiro/painel", outro, 200).get(campo).asBoolean()).isFalse();
        assertThat(api.get("/financeiro/numeros?meses=6", outro, 200).get(campo).asBoolean()).isFalse();

        // A permissão não muda: sem FINANCEIRO_LER segue 403, mesmo com o aviso ligado.
        JsonNode semFinanceiro = membro("Sem financeiro do aviso", Set.of("ALUNO_LER"));
        api.get("/financeiro/painel", semFinanceiro, 403);
        api.get("/financeiro/numeros?meses=6", semFinanceiro, 403);
    }

    @Test
    void numerosEPainelSomamRecebidoPrevistoAtrasoEReceitaRecorrente() throws Exception {
        UUID alunoA = aluno();
        UUID alunoB = aluno();
        UUID alunoC = aluno();
        JsonNode mensal = plano("Mensal do painel", 10000, "MENSAL");
        JsonNode trimestral = plano("Trimestral do painel", 10000, "TRIMESTRAL");
        JsonNode unico = plano("Único do painel", 50000, "PARCELA_UNICA");
        contratarHoje(alunoA, mensal);
        contratarHoje(alunoB, trimestral);
        contratarHoje(alunoC, unico);
        baixar(cobrancas(alunoA).get(0), hoje, 200);
        JsonNode cobrancaB = cobrancas(alunoB).get(0);
        jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?::uuid", hoje.minusDays(2).toString(),
                cobrancaB.get("id").asString());

        JsonNode numeros = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(numeros.get("meses").get(5).get("recebidoCentavos").asLong()).isEqualTo(10000);
        // Mensal 10000 + trimestral 10000/3 (3333, arredondado) ; a parcela única fica de fora.
        assertThat(numeros.get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(10000 + 3333);
        // Previsto: abertas com vencimento de hoje em diante (só a do aluno C, que vence hoje; pagar não gera a seguinte).
        assertThat(numeros.get("previstoCentavos").asLong()).isEqualTo(50000);
        assertThat(numeros.get("inadimplenciaPercentual").decimalValue()).isEqualByComparingTo("100.0");

        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Venda fictícia",
                "valorCentavos", 5000, "tipo", "ENTRADA"), 200);
        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Aluguel fictício",
                "valorCentavos", 2000, "tipo", "SAIDA", "categoria", "Espaço"), 200);

        JsonNode painel = api.get("/financeiro/painel", admin, 200);
        assertThat(painel.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(painel.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(10000);
        assertThat(painel.get("cartoes").get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(1);
        assertThat(painel.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(painel.get("cartoes").get("valorMedioPorAlunoCentavos").asLong()).isEqualTo(10000);
        assertThat(painel.get("cartoes").get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(13333);
        assertThat(painel.get("inadimplencia").get("percentual").decimalValue()).isEqualByComparingTo("100.0");
        assertThat(painel.get("porForma")).hasSize(1);
        assertThat(painel.get("porForma").get(0).get("forma").asString()).isEqualTo("PIX_DIRETO");
        assertThat(painel.get("porForma").get(0).get("valorCentavos").asLong()).isEqualTo(10000);
        assertThat(painel.get("porPlano")).hasSize(1);
        assertThat(painel.get("porPlano").get(0).get("nome").asString()).startsWith("Mensal do painel");
        assertThat(painel.get("movimentoDeAlunos").get(5).get("contratacoesNovas").asLong()).isEqualTo(3);
        JsonNode resultado = painel.get("resultadoDoMes");
        assertThat(resultado.get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(resultado.get("entradasAvulsasCentavos").asLong()).isEqualTo(5000);
        assertThat(resultado.get("saidasAvulsasCentavos").asLong()).isEqualTo(2000);
        assertThat(resultado.get("resultadoCentavos").asLong()).isEqualTo(13000);
        assertThat(painel.get("proximosRecebimentos").get("fonte").asString()).isEqualTo("VENCIMENTO");

        JsonNode meus = api.get("/financeiro/painel?meus=true", admin, 200);
        assertThat(meus.get("somenteMeus").asBoolean()).isTrue();
        assertThat(nulo(meus.get("resultadoDoMes").get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(meus.get("resultadoDoMes").get("resultadoCentavos"))).isTrue();
        assertThat(nulo(meus.get("serie").get(5).get("entradasAvulsasCentavos"))).isTrue();

        JsonNode inadimplentes = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(inadimplentes.get("itens")).hasSize(1);
        assertThat(inadimplentes.get("itens").get(0).get("alunoId").asString()).isEqualTo(alunoB.toString());
        assertThat(inadimplentes.get("itens").get(0).get("diasDeAtraso").asLong()).isEqualTo(2);

        api.get("/financeiro/painel?de=" + hoje.minusMonths(30) + "&ate=" + hoje, admin, 400);
        api.get("/financeiro/painel?de=" + hoje + "&ate=" + hoje.minusMonths(2), admin, 400);
        assertThat(api.get("/financeiro/painel?de=" + hoje.minusMonths(23) + "&ate=" + hoje, admin, 200).get("serie")).hasSize(24);
    }

    @Test
    void meusSoTrazOsAlunosDeQuemPedeEOutroResponsavelVeOsDele() throws Exception {
        JsonNode outroResponsavel = membro("Outro responsável", Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        String idDoOutro = outroResponsavel.path("usuario").path("id").asString();
        assertThat(idDoOutro).isNotBlank();

        // a1 e a3 são do administrador (quem cria é o responsável); a2 e a4 são do outro responsável.
        UUID a1 = aluno();
        UUID a3 = aluno();
        UUID a2 = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Do Outro " + UUID.randomUUID(),
                "responsavelId", idDoOutro), 200).get("id").asString());
        UUID a4 = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Do Outro " + UUID.randomUUID(),
                "responsavelId", idDoOutro), 200).get("id").asString());
        contratarHoje(a1, plano("Plano 10", 10000, "MENSAL"));
        contratarHoje(a2, plano("Plano 20", 20000, "MENSAL"));
        contratarHoje(a3, plano("Plano 30", 30000, "MENSAL"));
        contratarHoje(a4, plano("Plano 40", 40000, "MENSAL"));
        vencerHaDias(cobrancas(a1).get(0), 3);
        vencerHaDias(cobrancas(a2).get(0), 2);
        baixar(cobrancas(a3).get(0), hoje, 200);
        baixar(cobrancas(a4).get(0), hoje, 200);
        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Venda fictícia",
                "valorCentavos", 5000, "tipo", "ENTRADA"), 200);

        // Cobranças
        assertThat(campo(api.get("/financeiro/cobrancas?meus=true", admin, 200).get("itens"), "alunoId"))
                .containsExactlyInAnyOrder(a1.toString(), a3.toString());
        assertThat(campo(api.get("/financeiro/cobrancas?meus=true", outroResponsavel, 200).get("itens"), "alunoId"))
                .containsExactlyInAnyOrder(a2.toString(), a4.toString());
        assertThat(campo(api.get("/financeiro/cobrancas", admin, 200).get("itens"), "alunoId"))
                .containsExactlyInAnyOrder(a1.toString(), a2.toString(), a3.toString(), a4.toString());
        assertThat(campo(api.get("/financeiro/cobrancas?meus=false", admin, 200).get("itens"), "alunoId")).hasSize(4);

        // Painel do administrador: "meus" só soma a1 e a3; lançamentos avulsos e resultado ficam sem dado.
        JsonNode meus = api.get("/financeiro/painel?meus=true", admin, 200);
        assertThat(meus.get("somenteMeus").asBoolean()).isTrue();
        assertThat(meus.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(meus.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(meus.get("cartoes").get("valorMedioPorAlunoCentavos").asLong()).isEqualTo(30000);
        assertThat(meus.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(10000);
        assertThat(meus.get("cartoes").get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(1);
        assertThat(meus.get("cartoes").get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(10000 + 30000);
        assertThat(meus.get("porForma")).hasSize(1);
        assertThat(meus.get("porForma").get(0).get("valorCentavos").asLong()).isEqualTo(30000);
        assertThat(meus.get("porPlano")).hasSize(1);
        assertThat(meus.get("porPlano").get(0).get("nome").asString()).startsWith("Plano 30");
        assertThat(meus.get("movimentoDeAlunos").get(5).get("contratacoesNovas").asLong()).isEqualTo(2);
        assertThat(meus.get("serie").get(5).get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(nulo(meus.get("serie").get(5).get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(meus.get("serie").get(5).get("saidasAvulsasCentavos"))).isTrue();
        assertThat(nulo(meus.get("serie").get(5).get("resultadoCentavos"))).isTrue();
        JsonNode resultadoMeus = meus.get("resultadoDoMes");
        assertThat(resultadoMeus.get("recebidoCentavos").asLong()).isEqualTo(30000);
        assertThat(nulo(resultadoMeus.get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(resultadoMeus.get("saidasAvulsasCentavos"))).isTrue();
        assertThat(nulo(resultadoMeus.get("resultadoCentavos"))).isTrue();

        // Sem "meus": todos os quatro e as avulsas aparecem.
        JsonNode todos = api.get("/financeiro/painel", admin, 200);
        assertThat(todos.get("somenteMeus").asBoolean()).isFalse();
        assertThat(todos.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(70000);
        assertThat(todos.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(30000);
        assertThat(todos.get("cartoes").get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(2);
        assertThat(todos.get("cartoes").get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(100000);
        assertThat(todos.get("movimentoDeAlunos").get(5).get("contratacoesNovas").asLong()).isEqualTo(4);
        assertThat(todos.get("resultadoDoMes").get("entradasAvulsasCentavos").asLong()).isEqualTo(5000);
        assertThat(todos.get("resultadoDoMes").get("resultadoCentavos").asLong()).isEqualTo(75000);

        // O outro responsável vê o que é dele (e nunca o do administrador), também sem avulsas.
        JsonNode doOutro = api.get("/financeiro/painel?meus=true", outroResponsavel, 200);
        assertThat(doOutro.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(40000);
        assertThat(doOutro.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(20000);
        assertThat(doOutro.get("cartoes").get("receitaRecorrenteMensalCentavos").asLong()).isEqualTo(20000 + 40000);
        assertThat(doOutro.get("movimentoDeAlunos").get(5).get("contratacoesNovas").asLong()).isEqualTo(2);
        assertThat(nulo(doOutro.get("resultadoDoMes").get("entradasAvulsasCentavos"))).isTrue();
        assertThat(nulo(doOutro.get("resultadoDoMes").get("resultadoCentavos"))).isTrue();

        // Inadimplentes
        JsonNode inadMeus = api.get("/financeiro/inadimplentes?meus=true", admin, 200);
        assertThat(campo(inadMeus.get("itens"), "alunoId")).containsExactly(a1.toString());
        assertThat(inadMeus.get("total").asLong()).isEqualTo(1);
        assertThat(inadMeus.get("valorTotalCentavos").asLong()).isEqualTo(10000);
        JsonNode inadOutro = api.get("/financeiro/inadimplentes?meus=true", outroResponsavel, 200);
        assertThat(campo(inadOutro.get("itens"), "alunoId")).containsExactly(a2.toString());
        assertThat(inadOutro.get("valorTotalCentavos").asLong()).isEqualTo(20000);
        JsonNode inadTodos = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(campo(inadTodos.get("itens"), "alunoId")).containsExactlyInAnyOrder(a1.toString(), a2.toString());
        assertThat(inadTodos.get("valorTotalCentavos").asLong()).isEqualTo(30000);
    }

    @Test
    void desfazerABaixaManualTiraOValorDoRecebidoEDoPainel() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do recebido", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);

        // Antes da baixa: nada recebido (0, a consulta rodou); o previsto é só a cobrança de hoje.
        assertThat(zero(api.get("/financeiro/numeros?meses=6", admin, 200).get("meses").get(5).get("recebidoCentavos"))).isTrue();
        assertThat(api.get("/financeiro/numeros?meses=6", admin, 200).get("previstoCentavos").asLong()).isEqualTo(10000);
        assertThat(zero(api.get("/financeiro/painel", admin, 200).get("cartoes").get("recebidoCentavos"))).isTrue();

        // Com a baixa: soma no recebido (números e painel).
        JsonNode paga = baixar(aberta, hoje, 200);
        assertThat(api.get("/financeiro/numeros?meses=6", admin, 200).get("meses").get(5).get("recebidoCentavos").asLong())
                .isEqualTo(10000);
        JsonNode comBaixa = api.get("/financeiro/painel", admin, 200);
        assertThat(comBaixa.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(comBaixa.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(comBaixa.get("serie").get(5).get("recebidoCentavos").asLong()).isEqualTo(10000);
        assertThat(comBaixa.get("porForma")).hasSize(1);
        assertThat(comBaixa.get("resultadoDoMes").get("recebidoCentavos").asLong()).isEqualTo(10000);

        // Desfeita a baixa: o valor sai do recebido e a cobrança volta a ser prevista.
        motivo("/cobrancas/" + aberta.get("id").asString() + "/desfazer-baixa", paga, 200);
        JsonNode numeros = api.get("/financeiro/numeros?meses=6", admin, 200);
        assertThat(zero(numeros.get("meses").get(5).get("recebidoCentavos"))).isTrue();
        assertThat(numeros.get("previstoCentavos").asLong()).isEqualTo(10000);
        JsonNode semBaixa = api.get("/financeiro/painel", admin, 200);
        assertThat(zero(semBaixa.get("cartoes").get("recebidoCentavos"))).isTrue();
        assertThat(zero(semBaixa.get("cartoes").get("alunosPagantes"))).isTrue();
        // Sem pagante não há média: o nulo é o "—" certo.
        assertThat(nulo(semBaixa.get("cartoes").get("valorMedioPorAlunoCentavos"))).isTrue();
        assertThat(zero(semBaixa.get("serie").get(5).get("recebidoCentavos"))).isTrue();
        assertThat(semBaixa.get("porForma")).isEmpty();
        assertThat(semBaixa.get("porPlano")).isEmpty();
        assertThat(zero(semBaixa.get("resultadoDoMes").get("recebidoCentavos"))).isTrue();
        assertThat(zero(semBaixa.get("resultadoDoMes").get("resultadoCentavos"))).isTrue();
    }

    @Test
    void canceladaEEstornadaFicamForaDoRecebidoEDaInadimplencia() throws Exception {
        UUID aberta = aluno();
        UUID cancelada = aluno();
        UUID estornada = aluno();
        UUID paga = aluno();
        contratarHoje(aberta, plano("Plano aberto", 10000, "MENSAL"));
        contratarHoje(cancelada, plano("Plano cancelado", 20000, "MENSAL"));
        contratarHoje(estornada, plano("Plano estornado", 30000, "MENSAL"));
        contratarHoje(paga, plano("Plano pago", 40000, "MENSAL"));

        vencerHaDias(cobrancas(aberta).get(0), 3);
        JsonNode paraCancelar = cobrancas(cancelada).get(0);
        vencerHaDias(paraCancelar, 3);
        JsonNode canceladaAgora = motivo("/cobrancas/" + paraCancelar.get("id").asString() + "/cancelar",
                cobrancas(cancelada).get(0), 200);
        assertThat(canceladaAgora.get("situacao").asString()).isEqualTo("CANCELADA");
        JsonNode paraEstornar = cobrancas(estornada).get(0);
        vencerHaDias(paraEstornar, 4);
        JsonNode pagaAntes = baixar(cobrancas(estornada).get(0), hoje, 200);
        // Antes do estorno a baixa conta no recebido (30000 + 40000 depois da baixa abaixo).
        baixar(cobrancas(paga).get(0), hoje, 200);
        assertThat(api.get("/financeiro/painel", admin, 200).get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(70000);
        estornar(estornada, pagaAntes);
        assertThat(porCompetencia(estornada, hoje).get("situacao").asString()).isEqualTo("ESTORNADA");

        // Recebido: só a paga de verdade.
        JsonNode painel = api.get("/financeiro/painel", admin, 200);
        assertThat(painel.get("cartoes").get("recebidoCentavos").asLong()).isEqualTo(40000);
        assertThat(painel.get("cartoes").get("alunosPagantes").asLong()).isEqualTo(1);
        assertThat(painel.get("cartoes").get("valorMedioPorAlunoCentavos").asLong()).isEqualTo(40000);
        assertThat(painel.get("porForma")).hasSize(1);
        assertThat(painel.get("porForma").get(0).get("valorCentavos").asLong()).isEqualTo(40000);
        assertThat(painel.get("porPlano")).hasSize(1);
        assertThat(painel.get("porPlano").get(0).get("nome").asString()).startsWith("Plano pago");
        assertThat(painel.get("serie").get(5).get("recebidoCentavos").asLong()).isEqualTo(40000);
        assertThat(painel.get("resultadoDoMes").get("recebidoCentavos").asLong()).isEqualTo(40000);
        assertThat(api.get("/financeiro/numeros?meses=6", admin, 200).get("meses").get(5).get("recebidoCentavos").asLong())
                .isEqualTo(40000);

        // Inadimplência: só a aberta vencida; cancelada e estornada não entram no atraso.
        assertThat(painel.get("cartoes").get("venceuNoPeriodo").get("valorCentavos").asLong()).isEqualTo(10000);
        assertThat(painel.get("cartoes").get("venceuNoPeriodo").get("cobrancas").asLong()).isEqualTo(1);
        assertThat(painel.get("inadimplencia").get("vencidoCentavos").asLong()).isEqualTo(10000);
        // A cancelada não entra nem no que foi cobrado (aberta 10000 + estornada 30000 é o teto).
        assertThat(painel.get("inadimplencia").get("cobradoCentavos").asLong()).isLessThanOrEqualTo(10000 + 30000);
        JsonNode inadimplentes = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(campo(inadimplentes.get("itens"), "alunoId")).containsExactly(aberta.toString());
        assertThat(inadimplentes.get("total").asLong()).isEqualTo(1);
        assertThat(inadimplentes.get("valorTotalCentavos").asLong()).isEqualTo(10000);

        // As listas por situação separam cada uma.
        assertThat(campo(api.get("/financeiro/cobrancas?situacao=VENCIDA", admin, 200).get("itens"), "alunoId"))
                .containsExactly(aberta.toString());
        assertThat(campo(api.get("/financeiro/cobrancas?situacao=CANCELADA", admin, 200).get("itens"), "alunoId"))
                .containsExactly(cancelada.toString());
        assertThat(campo(api.get("/financeiro/cobrancas?situacao=ESTORNADA", admin, 200).get("itens"), "alunoId"))
                .containsExactly(estornada.toString());
    }

    // ---- lançamentos e CSV ----

    @Test
    void lancamentosTemVersaoLimitesEAuditoriaFixa() throws Exception {
        JsonNode criado = api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "  Material  ",
                "valorCentavos", 7500, "tipo", "SAIDA", "categoria", "Equipamento"), 200);
        String id = criado.get("id").asString();
        assertThat(criado.get("descricao").asString()).isEqualTo("Material");
        assertThat(auditorias("LANCAMENTO_FINANCEIRO_CRIADO", id)).isEqualTo(1);

        for (long invalido : new long[] {0, -5, PagamentosDtos.VALOR_MAXIMO + 1}) {
            api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "x",
                    "valorCentavos", invalido, "tipo", "ENTRADA"), 400);
        }
        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", " ", "valorCentavos", 1,
                "tipo", "ENTRADA"), 400);
        assertThat(codigo(api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.minusYears(11).toString(),
                "descricao", "Antigo", "valorCentavos", 1, "tipo", "ENTRADA"), 422))).isEqualTo("LANCAMENTO_INVALIDO");

        Map<String, Object> alteracao = new LinkedHashMap<>();
        alteracao.put("data", hoje.toString());
        alteracao.put("descricao", "Material novo");
        alteracao.put("valorCentavos", 8000);
        alteracao.put("tipo", "SAIDA");
        alteracao.put("versao", criado.get("versao").asLong());
        JsonNode alterado = api.put("/financeiro/lancamentos/" + id, admin, alteracao, 200);
        assertThat(alterado.get("valorCentavos").asLong()).isEqualTo(8000);
        assertThat(codigo(api.put("/financeiro/lancamentos/" + id, admin, alteracao, 409))).isEqualTo("CONFLITO_EDICAO");
        assertThat(codigo(api.delete("/financeiro/lancamentos/" + id + "?versao=" + criado.get("versao").asLong(), admin, 409)))
                .isEqualTo("CONFLITO_EDICAO");

        assertThat(api.get("/financeiro/lancamentos?de=" + hoje + "&ate=" + hoje, admin, 200).get("itens")).hasSize(1);
        api.delete("/financeiro/lancamentos/" + id + "?versao=" + alterado.get("versao").asLong(), admin, 204);
        assertThat(api.get("/financeiro/lancamentos", admin, 200).get("itens")).isEmpty();
        assertThat(auditorias("LANCAMENTO_FINANCEIRO_EXCLUIDO", id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select resumo from auditoria where acao = 'LANCAMENTO_FINANCEIRO_EXCLUIDO' and entidade_id = ?::uuid",
                String.class, id)).isEqualTo("Excluiu um lançamento financeiro.");
    }

    @Test
    void exportacaoCsvProtegeFormulaTemCabecalhosDeSegurancaELimiteDeLinhas() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno do CSV");
        contratarHoje(aluno, plano("Plano do CSV", 12345, "MENSAL"));
        for (String descricao : List.of("=1+1", "+cmd", "-2", "@soma", "Com;ponto e vírgula")) {
            api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", descricao,
                    "valorCentavos", 100, "tipo", "ENTRADA"), 200);
        }

        var resposta = mvc.perform(MockMvcRequestBuilders.get("/financeiro/exportacao?de=" + hoje.minusDays(1) + "&ate=" + hoje.plusDays(40))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        assertThat(resposta.getHeader("Cache-Control")).contains("no-store");
        assertThat(resposta.getHeader("Content-Disposition")).contains("attachment").contains(".csv");
        assertThat(resposta.getContentType()).startsWith("text/csv");
        String csv = resposta.getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith(MARCA_DE_ORDEM + CABECALHO_DO_CSV + "\r\n");
        assertThat(csv).contains(";'=1+1;").contains(";'+cmd;").contains(";'-2;").contains(";'@soma;")
                .contains(";\"Com;ponto e vírgula\";");
        assertThat(csv).contains("Aluno do CSV").contains(";123,45").contains("COBRANCA;").contains("LANCAMENTO;");
        assertThat(jdbc.queryForObject("select resumo from auditoria where acao = 'FINANCEIRO_EXPORTADO' "
                + "and consultoria_id = (select consultoria_id from aluno where id = ?::uuid) limit 1",
                String.class, aluno.toString())).isEqualTo("Exportou o financeiro em CSV.");

        api.get("/financeiro/exportacao?de=" + hoje + "&ate=" + hoje.minusDays(1), admin, 400);

        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
        jdbc.update("insert into lancamento_financeiro(id, consultoria_id, data, descricao, valor_centavos, tipo) "
                + "select gen_random_uuid(), ?::uuid, ?::date, 'Linha ' || g, 100, 'ENTRADA' from generate_series(1, 5001) g",
                consultoria.toString(), hoje.toString());
        assertThat(codigo(api.get("/financeiro/exportacao?de=" + hoje + "&ate=" + hoje, admin, 422)))
                .isEqualTo("EXPORTACAO_GRANDE_DEMAIS");
    }

    private List<String> linhasDoCsv(JsonNode quem, LocalDate de, LocalDate ate) throws Exception {
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/financeiro/exportacao?de=" + de + "&ate=" + ate)
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(quem))).andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        String csv = resposta.getContentAsString(StandardCharsets.UTF_8);
        assertThat(csv).startsWith(MARCA_DE_ORDEM + CABECALHO_DO_CSV + "\r\n");
        // Só tabular: cabeçalho e linhas, nenhuma frase antes nem no meio.
        return List.of(csv.substring(MARCA_DE_ORDEM.length()).split("\r\n"));
    }

    @Test
    void exportacaoCsvTrazOAvisoDeHistoricoParcialEmTodasAsLinhas() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno do aviso no CSV");
        contratarHoje(aluno, plano("Plano do aviso no CSV", 12345, "MENSAL"));
        api.post("/financeiro/lancamentos", admin, Map.of("pedidoId", UUID.randomUUID(), "data", hoje.toString(), "descricao", "Lançamento do aviso",
                "valorCentavos", 100, "tipo", "ENTRADA"), 200);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class,
                aluno.toString());
        LocalDate de = hoje.minusDays(1);
        LocalDate ate = hoje.plusDays(40);

        // Não marcada: false na cobrança e no lançamento.
        List<String> sem = linhasDoCsv(admin, de, ate);
        assertThat(sem).hasSizeGreaterThanOrEqualTo(3).first().isEqualTo(CABECALHO_DO_CSV);
        assertThat(sem.subList(1, sem.size())).allSatisfy(l -> assertThat(l).endsWith(";false"));
        assertThat(sem).anySatisfy(l -> assertThat(l).startsWith("COBRANCA;"))
                .anySatisfy(l -> assertThat(l).startsWith("LANCAMENTO;"));

        // Marcada pela lógica da V073: true em todas.
        jdbc.execute((ConnectionCallback<Integer>) c -> V073__historico_financeiro_parcial.marcar(c, consultoria));
        List<String> com = linhasDoCsv(admin, de, ate);
        assertThat(com).hasSameSizeAs(sem).first().isEqualTo(CABECALHO_DO_CSV);
        assertThat(com.subList(1, com.size())).allSatisfy(l -> assertThat(l).endsWith(";true"));

        // Período sem linhas: só o cabeçalho, já com a coluna.
        assertThat(linhasDoCsv(admin, hoje.minusYears(3), hoje.minusYears(3).plusDays(1))).containsExactly(CABECALHO_DO_CSV);

        // Outra consultoria não herda a marca.
        JsonNode outro = api.novoTreinador();
        UUID alunoDeFora = api.criarAluno(outro, "Aluno de fora do aviso");
        contratar(outro, alunoDeFora, plano(outro, "Plano de fora", 5000, "MENSAL"), hoje, hoje.getDayOfMonth());
        List<String> fora = linhasDoCsv(outro, de, ate);
        assertThat(fora.subList(1, fora.size())).isNotEmpty().allSatisfy(l -> assertThat(l).endsWith(";false"));
    }

    // ---- /eu e auditoria ----

    @Test
    void euInformaSeOsPagamentosEstaoLigados() throws Exception {
        assertThat(api.get("/eu", admin, 200).get("pagamentosHabilitados").asBoolean()).isTrue();
        JsonNode loginAluno = api.convidarEEntrar(admin, aluno());
        assertThat(api.get("/eu", loginAluno, 200).get("pagamentosHabilitados").asBoolean()).isTrue();
    }

    @Test
    void euTrazAsChavesDePagarNoCelularSempreComoBooleanEDesligadasNaSuite() throws Exception {
        for (JsonNode login : new JsonNode[] {admin, api.convidarEEntrar(admin, aluno())}) {
            JsonNode eu = api.get("/eu", login, 200);
            assertThat(eu.get("pagarNoIos").isBoolean()).isTrue();
            assertThat(eu.get("pagarNoAndroid").isBoolean()).isTrue();
            assertThat(eu.get("pagarNoIos").asBoolean()).isFalse();
            assertThat(eu.get("pagarNoAndroid").asBoolean()).isFalse();
        }
    }

    // ---- serviço comum de baixa (estorno e contestação ainda sem chamador HTTP) ----

    @Test
    void caminhoDoProvedorBaixaComAlunoInativoEOEstornoManualContinuaRecusando() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do aluno que saiu", 10000, "MENSAL"));
        JsonNode paga = baixar(cobrancas(aluno).get(0), hoje, 200);
        gerarSeguinte();
        UUID pagaId = UUID.fromString(paga.get("id").asString());
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
        var tx = new TransactionTemplate(transacoes);
        // Sai da consultoria: a contratação encerra e a seguinte (aberta) é cancelada; a paga fica.
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        UUID seguinteId = UUID.fromString(cobrancas(aluno).get(0).get("id").asString());
        assertThat(cobrancas(aluno).get(0).get("situacao").asString()).isEqualTo("CANCELADA");

        // Pelo caminho manual a trava recusa aluno inativo...
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria,
                () -> tx.execute(s -> baixaDeCobranca.estornar(pagaId, "Devolvido", null))))
                .isInstanceOfSatisfying(ConflictException.class, e -> assertThat(e.getCodigo()).isEqualTo("ALUNO_INATIVO"));

        // O estorno nunca é automático: não existe caminho do provedor para ele (a consulta só gera aviso para conferir).
        // A baixa pelo provedor grava a transação (id_externo) mesmo com o aluno inativo.
        jdbc.update("update cobranca_aluno set situacao = 'ABERTA', motivo = null where id = ?::uuid", seguinteId.toString());
        var baixa = new BaixaDeCobranca.Baixa(CobrancaAluno.MANUAL, FormaDePagamento.PIX, hoje, null, null, null, "transacao-fake-1");
        var baixada = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.baixarDoProvedor(seguinteId, baixa)));
        assertThat(baixada.cobranca().getSituacao()).isEqualTo(CobrancaAluno.Situacao.PAGA);
        assertThat(jdbc.queryForObject("select id_externo from cobranca_aluno where id = ?::uuid", String.class,
                seguinteId.toString())).isEqualTo("transacao-fake-1");
    }

    @Test
    void estornarEContestarSaoIdempotentesESoValemParaCobrancaPaga() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano do estorno", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);
        UUID cobrancaId = UUID.fromString(aberta.get("id").asString());
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?::uuid", UUID.class, aluno.toString());
        var tx = new TransactionTemplate(transacoes);

        assertThatThrownBy(() -> TenantContext.executarComo(consultoria,
                () -> tx.execute(s -> baixaDeCobranca.estornar(cobrancaId, "Sem pagamento", null))))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria,
                () -> tx.execute(s -> baixaDeCobranca.contestar(cobrancaId, "Sem pagamento", null))))
                .isInstanceOf(ConflictException.class);

        baixar(aberta, hoje, 200);
        var estornada = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.estornar(cobrancaId, "Devolvido", null)));
        assertThat(estornada.mudou()).isTrue();
        assertThat(estornada.cobranca().getSituacao()).isEqualTo(CobrancaAluno.Situacao.ESTORNADA);
        var repetida = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.estornar(cobrancaId, "Devolvido", null)));
        assertThat(repetida.mudou()).isFalse();
        // Estornada não conta no recebido: a consulta rodou e não achou nada, então é 0.
        assertThat(zero(api.get("/financeiro/painel", admin, 200).get("cartoes").get("recebidoCentavos"))).isTrue();
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria,
                () -> tx.execute(s -> baixaDeCobranca.contestar(cobrancaId, "Contestou", null))))
                .isInstanceOf(ConflictException.class);

        // Contestação em outra cobrança paga.
        gerarSeguinte();
        JsonNode segunda = cobrancas(aluno).get(0);
        UUID segundaId = UUID.fromString(segunda.get("id").asString());
        baixar(segunda, hoje, 200);
        var contestada = TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.contestar(segundaId, "Contestou", null)));
        assertThat(contestada.cobranca().getSituacao()).isEqualTo(CobrancaAluno.Situacao.CONTESTADA);
        assertThat(TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.contestar(segundaId, "Contestou", null)))
                .mudou()).isFalse();

        // Provedor que o registro não conhece não baixa nada.
        UUID terceiraId = UUID.fromString(cobrancas(aluno).get(0).get("id").asString());
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria, () -> tx.execute(s -> baixaDeCobranca.baixar(terceiraId,
                new BaixaDeCobranca.Baixa("NAO_EXISTE", FormaDePagamento.PIX, hoje, null, null, null)))))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void treinadorMarcaContestacaoEstornoEContestacaoEncerradaComMotivoEVersao() throws Exception {
        UUID aluno = aluno();
        contratarHoje(aluno, plano("Plano da contestação", 10000, "MENSAL"));
        JsonNode aberta = cobrancas(aluno).get(0);
        String id = aberta.get("id").asString();

        // Em aberto nada disso vale.
        assertThat(codigo(motivo("/cobrancas/" + id + "/estornar", aberta, 409))).isEqualTo("COBRANCA_NAO_PAGA");
        assertThat(codigo(motivo("/cobrancas/" + id + "/contestar", aberta, 409))).isEqualTo("COBRANCA_NAO_PAGA");
        assertThat(codigo(motivo("/cobrancas/" + id + "/manter-paga", aberta, 409))).isEqualTo("COBRANCA_NAO_CONTESTADA");

        JsonNode paga = baixar(aberta, hoje, 200);
        api.post("/cobrancas/" + id + "/contestar", admin, Map.of("versao", paga.get("versao").asLong()), 400);
        api.post("/cobrancas/" + id + "/contestar", admin, Map.of("motivo", " ", "versao", paga.get("versao").asLong()), 400);
        assertThat(codigo(api.post("/cobrancas/" + id + "/contestar", admin,
                Map.of("motivo", "Contestou", "versao", paga.get("versao").asLong() + 5), 409))).isEqualTo("CONFLITO_EDICAO");
        JsonNode leitor = membro("Leitor da contestação", Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        motivo(leitor, "/cobrancas/" + id + "/contestar", paga, 403);
        motivo(leitor, "/cobrancas/" + id + "/estornar", paga, 403);
        motivo(leitor, "/cobrancas/" + id + "/manter-paga", paga, 403);

        // Contestada: a baixa fica e a repetição não audita de novo.
        JsonNode contestada = motivo("/cobrancas/" + id + "/contestar", paga, 200);
        assertThat(contestada.get("situacao").asString()).isEqualTo("CONTESTADA");
        assertThat(contestada.get("pagoEm").asString()).isEqualTo(hoje.toString());
        assertThat(contestada.get("forma").asString()).isEqualTo("PIX_DIRETO");
        assertThat(contestada.get("motivo").asString()).isEqualTo("Motivo fictício");
        motivo("/cobrancas/" + id + "/contestar", contestada, 200);
        assertThat(auditorias("COBRANCA_CONTESTADA", id)).isEqualTo(1);

        // A contestação terminou a favor: volta a paga, com a mesma baixa.
        JsonNode mantida = motivo("/cobrancas/" + id + "/manter-paga", contestada, 200);
        assertThat(mantida.get("situacao").asString()).isEqualTo("PAGA");
        assertThat(mantida.get("pagoEm").asString()).isEqualTo(hoje.toString());
        motivo("/cobrancas/" + id + "/manter-paga", mantida, 200);
        assertThat(auditorias("COBRANCA_CONTESTACAO_ENCERRADA", id)).isEqualTo(1);

        // Contestada de novo e perdida: estornada, sem volta.
        JsonNode outraVez = motivo("/cobrancas/" + id + "/contestar", mantida, 200);
        JsonNode estornada = motivo("/cobrancas/" + id + "/estornar", outraVez, 200);
        assertThat(estornada.get("situacao").asString()).isEqualTo("ESTORNADA");
        assertThat(estornada.get("pagoEm").asString()).isEqualTo(hoje.toString());
        motivo("/cobrancas/" + id + "/estornar", estornada, 200);
        assertThat(auditorias("COBRANCA_ESTORNADA", id)).isEqualTo(1);
        assertThat(codigo(motivo("/cobrancas/" + id + "/manter-paga", estornada, 409))).isEqualTo("COBRANCA_NAO_CONTESTADA");
        assertThat(codigo(motivo("/cobrancas/" + id + "/contestar", estornada, 409))).isEqualTo("COBRANCA_NAO_PAGA");
        assertThat(codigo(motivo("/cobrancas/" + id + "/desfazer-baixa", estornada, 409))).isEqualTo("COBRANCA_NAO_PAGA");

        // Paga direto para estornada também vale.
        gerarSeguinte();
        JsonNode segunda = baixar(cobrancas(aluno).get(0), hoje, 200);
        assertThat(motivo("/cobrancas/" + segunda.get("id").asString() + "/estornar", segunda, 200).get("situacao").asString())
                .isEqualTo("ESTORNADA");
    }
}
