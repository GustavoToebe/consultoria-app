package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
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
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/** Banco e dados das contas: cifrados, fora da listagem, do log e da auditoria, e "Criar conta" repetido. Dados fictícios. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class ContaComDadosIntegrationTest extends AbstractIntegrationTest {

    private static final String TITULAR = "Titular Inventado Zeta";
    private static final String AGENCIA = "7391-X";
    private static final String NUMERO = "5820146-9";
    private static final String[] SEGREDOS = {TITULAR, AGENCIA, NUMERO, "5820146"};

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

    @Test
    void cifraNoBancoResumeNaListaECopiaOsDados(CapturedOutput saida) throws Exception {
        JsonNode criada = api.post("/financeiro/contas", admin, comDados("BANCO"), 200);
        String id = criada.get("id").asString();
        assertThat(criada.get("bancoCodigo").asString()).isEqualTo("341");
        assertThat(criada.get("dados").get("temTitular").asBoolean()).isTrue();
        assertThat(criada.get("dados").get("temAgencia").asBoolean()).isTrue();
        assertThat(criada.get("dados").get("finalDaConta").asString()).isEqualTo("1469");
        assertThat(criada.get("dados").get("modalidade").asString()).isEqualTo("CORRENTE");
        assertThat(api.get("/financeiro/contas", admin, 200).toString()).doesNotContain(SEGREDOS);

        String linha = jdbc.queryForObject("select c::text from conta_financeira c where id = ?::uuid", String.class, id);
        assertThat(linha).doesNotContain(SEGREDOS).contains("v1:teste:");

        JsonNode dados = api.post("/financeiro/contas/" + id + "/dados", admin, Map.of(), 200);
        assertThat(dados.get("titular").asString()).isEqualTo(TITULAR);
        assertThat(dados.get("agencia").asString()).isEqualTo(AGENCIA);
        assertThat(dados.get("numero").asString()).isEqualTo(NUMERO);
        assertThat(dados.get("modalidade").asString()).isEqualTo("CORRENTE");

        assertThat(jdbc.queryForList("select resumo from auditoria where consultoria_id = ?::uuid "
                + "and acao = 'CONTA_FINANCEIRA_DADOS_COPIADOS'", String.class, consultoria()))
                .containsExactly("Copiou os dados de uma conta do financeiro.");

        // Recusas também não repetem o que veio, nem no corpo nem no log.
        Map<String, Object> ruim = comDados("BANCO");
        ruim.put("dados", Map.of("numero", NUMERO + " senha"));
        JsonNode recusa = api.post("/financeiro/contas", admin, ruim, 422);
        assertThat(recusa.get("codigo").asString()).isEqualTo("CONTA_INVALIDA");
        assertThat(recusa.toString()).doesNotContain(SEGREDOS);
        Map<String, Object> pedido = comDados("BANCO");
        api.post("/financeiro/contas", admin, pedido, 200);
        pedido.put("nome", "Outra fictícia");
        assertThat(api.post("/financeiro/contas", admin, pedido, 409).toString()).doesNotContain(SEGREDOS);

        assertThat(jdbc.queryForList("select a::text from auditoria a where consultoria_id = ?::uuid", String.class,
                consultoria())).isNotEmpty().allSatisfy(a -> assertThat(a).doesNotContain(SEGREDOS));
        assertThat(saida.getAll()).doesNotContain(SEGREDOS);
    }

    @Test
    void omitidoMantemVazioApagaEDinheiroNaoGuardaNada() throws Exception {
        String id = api.post("/financeiro/contas", admin, comDados("RECEBIMENTO"), 200).get("id").asString();

        JsonNode mantida = alterar(id, "RECEBIMENTO", Map.of());
        assertThat(mantida.get("bancoCodigo").asString()).isEqualTo("341");
        assertThat(mantida.get("dados").get("finalDaConta").asString()).isEqualTo("1469");
        assertThat(api.post("/financeiro/contas/" + id + "/dados", admin, Map.of(), 200).get("titular").asString())
                .isEqualTo(TITULAR);

        JsonNode parcial = alterar(id, "RECEBIMENTO", Map.of("dados", Map.of("titular", "", "numero", "11223-3")));
        assertThat(parcial.get("dados").get("temTitular").asBoolean()).isFalse();
        assertThat(parcial.get("dados").get("temAgencia").asBoolean()).isTrue();
        assertThat(parcial.get("dados").get("finalDaConta").asString()).isEqualTo("233");

        JsonNode semDados = alterar(id, "RECEBIMENTO", Map.of("removerDados", true));
        assertThat(semDados.get("bancoCodigo").asString()).isEqualTo("341");
        assertVazios(semDados);
        assertThat(alterar(id, "RECEBIMENTO", Map.of("bancoCodigo", "")).get("bancoCodigo").isNull()).isTrue();

        alterar(id, "BANCO", comDados("BANCO"));
        JsonNode dinheiro = alterar(id, "DINHEIRO", Map.of());
        assertThat(dinheiro.get("bancoCodigo").isNull()).isTrue();
        assertVazios(dinheiro);
        assertThat(jdbc.queryForObject("select count(*) from conta_financeira where id = ?::uuid and titular_cifrado is null "
                + "and agencia_cifrada is null and numero_cifrado is null and modalidade is null and banco_codigo is null",
                Long.class, id)).isOne();
        assertVazios(api.post("/financeiro/contas", admin, comDados("DINHEIRO"), 200));
    }

    @Test
    void outraConsultoriaNaoVeNemCopiaESoLeituraNaoCopia() throws Exception {
        String id = api.post("/financeiro/contas", admin, comDados("BANCO"), 200).get("id").asString();
        String dados = "/financeiro/contas/" + id + "/dados";

        JsonNode outro = api.novoTreinador();
        api.post(dados, outro, Map.of(), 404);
        api.put("/financeiro/contas/" + id, outro, comVersao(comDados("BANCO"), 0), 404);

        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        assertThat(api.get("/financeiro/contas", leitor, 200).toString()).doesNotContain(SEGREDOS);
        api.post(dados, leitor, Map.of(), 403);
        api.post(dados, membro(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR", "ALUNO_LER")), Map.of(), 200);
    }

    @Test
    void mesmoPedidoDevolveAMesmaContaEOutroConteudoEConflito() throws Exception {
        Map<String, Object> pedido = comDados("BANCO");
        String id = api.post("/financeiro/contas", admin, pedido, 200).get("id").asString();
        assertThat(api.post("/financeiro/contas", admin, pedido, 200).get("id").asString()).isEqualTo(id);
        for (Map<String, Object> mudanca : List.<Map<String, Object>>of(Map.of("saldoInicialCentavos", 1),
                Map.of("bancoCodigo", "001"), Map.of("dados", Map.of("numero", "11223-3")))) {
            Map<String, Object> outro = new LinkedHashMap<>(pedido);
            outro.putAll(mudanca);
            assertThat(api.post("/financeiro/contas", admin, outro, 409).get("codigo").asString()).isEqualTo("PEDIDO_JA_USADO");
        }
        assertThat(total()).isOne();

        // O pedido é de cada consultoria.
        JsonNode outro = api.novoTreinador();
        assertThat(api.post("/financeiro/contas", outro, pedido, 200).get("id").asString()).isNotEqualTo(id);
        assertThat(total()).isOne();
    }

    @Test
    void criarAContaAoMesmoTempoNaoDuplica() throws Exception {
        for (int rodada = 1; rodada <= 5; rodada++) {
            Map<String, Object> pedido = comDados("BANCO");
            CountDownLatch largada = new CountDownLatch(1);
            List<String> ids = new ArrayList<>();
            try (var fila = Executors.newFixedThreadPool(4)) {
                List<Future<String>> envios = new ArrayList<>();
                for (int i = 0; i < 4; i++) {
                    envios.add(fila.submit(() -> {
                        largada.await();
                        return api.post("/financeiro/contas", admin, pedido, 200).get("id").asString();
                    }));
                }
                largada.countDown();
                for (Future<String> envio : envios) {
                    ids.add(envio.get());
                }
            }
            assertThat(ids).containsOnly(ids.getFirst());
            assertThat(total()).isEqualTo(rodada);
        }
    }

    private Map<String, Object> comDados(String tipo) {
        Map<String, Object> corpo = corpo(tipo);
        corpo.put("pedidoId", UUID.randomUUID());
        corpo.put("bancoCodigo", "341");
        corpo.put("dados", Map.of("titular", TITULAR, "agencia", AGENCIA, "numero", NUMERO, "modalidade", "CORRENTE"));
        return corpo;
    }

    private Map<String, Object> corpo(String tipo) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", "Conta fictícia");
        corpo.put("tipo", tipo);
        corpo.put("saldoInicialCentavos", 0);
        corpo.put("dataInicial", hoje.toString());
        return corpo;
    }

    private static Map<String, Object> comVersao(Map<String, Object> corpo, long versao) {
        corpo.put("versao", versao);
        return corpo;
    }

    /** PUT com o básico e, por cima, só o que {@code extra} traz. */
    private JsonNode alterar(String id, String tipo, Map<String, Object> extra) throws Exception {
        long versao = jdbc.queryForObject("select versao from conta_financeira where id = ?::uuid", Long.class, id);
        Map<String, Object> corpo = corpo(tipo);
        extra.forEach((campo, valor) -> {
            if (campo.equals("bancoCodigo") || campo.equals("dados") || campo.equals("removerDados")) {
                corpo.put(campo, valor);
            }
        });
        return api.put("/financeiro/contas/" + id, admin, comVersao(corpo, versao), 200);
    }

    private static void assertVazios(JsonNode conta) {
        JsonNode dados = conta.get("dados");
        assertThat(dados.get("temTitular").asBoolean()).isFalse();
        assertThat(dados.get("temAgencia").asBoolean()).isFalse();
        assertThat(dados.get("finalDaConta").isNull()).isTrue();
        assertThat(dados.get("modalidade").isNull()).isTrue();
    }

    private String consultoria() {
        return jdbc.queryForObject("select consultoria_id::text from usuario where id = ?::uuid", String.class,
                admin.get("usuario").get("id").asString());
    }

    private long total() {
        return jdbc.queryForObject("select count(*) from conta_financeira where consultoria_id = ?::uuid", Long.class,
                consultoria());
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
