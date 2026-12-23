package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static br.com.treinos.api.pagamentos.ContratoDeTeste.HOJE;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /financeiro/pendencias-de-cobranca}: um item por aluno, {@code ATRASO} (só com o aviso de atraso ligado) ou
 * {@code SEM_PAGAMENTO_APOS_LEMBRETE} (lembrete DEPOIS enviado, que vence o atraso), mais atrasados primeiro, até 50, com o
 * "meus" dos inadimplentes. Cobranças avulsas com o vencimento movido por JDBC; só dados fictícios, cada teste com a própria
 * consultoria.
 */
@AutoConfigureMockMvc
class PendenciasDeCobrancaIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/financeiro/pendencias-de-cobranca";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;
    private ContratoDeTeste contrato;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        contrato = new ContratoDeTeste(api, admin);
    }

    // ---- Montagem ----

    private static String idDe(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, idDe(login));
    }

    private UUID aluno(JsonNode quem, JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", quem, Map.of("nome", nome + " " + UUID.randomUUID(),
                "responsavelId", idDe(responsavel)), 200).get("id").asString());
    }

    /** Uma cobrança avulsa aberta para cada aluno, vencida há {@code dias}; devolve o id da cobrança por aluno. */
    private Map<UUID, UUID> vencidas(JsonNode quem, List<UUID> alunos, int dias) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("alunoIds", alunos.stream().map(UUID::toString).toList());
        corpo.put("descricao", "Avulsa fictícia");
        corpo.put("valorCentavos", 5_000);
        corpo.put("primeiroVencimento", HOJE.plusDays(1).toString());
        corpo.put("parcelas", 1);
        api.post("/financeiro/cobrancas-avulsas", quem, corpo, 201);
        Map<UUID, UUID> porAluno = new LinkedHashMap<>();
        for (UUID a : alunos) {
            UUID cobranca = jdbc.queryForObject("select id from cobranca_aluno where aluno_id = ? and vencimento = ?",
                    UUID.class, a, HOJE.plusDays(1));
            jdbc.update("update cobranca_aluno set vencimento = ? where id = ?", HOJE.minusDays(dias), cobranca);
            porAluno.put(a, cobranca);
        }
        return porAluno;
    }

    private UUID vencida(UUID aluno, int dias) throws Exception {
        return vencidas(admin, List.of(aluno), dias).get(aluno);
    }

    /** Pelo cartão "Atraso" dos Lembretes, que grava a regra "Pagamento atrasado". */
    private void avisoDeAtraso(JsonNode quem, boolean ligado, int dias) throws Exception {
        JsonNode atual = api.get("/financeiro/lembretes", quem, 200);
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("ligado", false, "diasAntes", 3, "noDia", true, "diasDepois", 3,
                "atrasoAvisoLigado", ligado, "atrasoAvisoDias", dias));
        if (!atual.path("versao").isNull()) {
            corpo.put("versao", atual.path("versao").asLong());
        }
        api.put("/financeiro/lembretes", quem, corpo, 200);
    }

    private Instant lembreteDepois(JsonNode quem, UUID cobranca, String situacao) {
        Instant enviadoEm = "ENVIADO".equals(situacao) ? Instant.now().minus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MILLIS) : null;
        jdbc.update("insert into lembrete_cobranca (id, consultoria_id, cobranca_id, tipo, data_prevista, situacao, enviado_em) "
                + "values (gen_random_uuid(), ?, ?, 'DEPOIS', ?, ?, ?)", consultoriaDe(quem), cobranca, HOJE.minusDays(1),
                situacao, enviadoEm == null ? null : java.sql.Timestamp.from(enviadoEm));
        return enviadoEm;
    }

    private JsonNode pendencias(JsonNode quem, String consulta) throws Exception {
        return api.get(ROTA + consulta, quem, 200);
    }

    private static List<String> alunos(JsonNode resposta) {
        List<String> ids = new ArrayList<>();
        resposta.get("itens").forEach(i -> ids.add(i.get("alunoId").asString()));
        return ids;
    }

    // ---- ATRASO ----

    @Test
    void avisoDesligadoNaoGeraAtraso() throws Exception {
        UUID a = aluno(admin, admin, "Aluno Fictício");
        vencida(a, 30);

        assertThat(pendencias(admin, "").get("itens")).isEmpty();
        avisoDeAtraso(admin, false, 3);
        assertThat(pendencias(admin, "").get("total").asLong()).isZero();
    }

    @Test
    void avisoLigadoContaPelaVencidaMaisAntigaAPartirDoLimite() throws Exception {
        avisoDeAtraso(admin, true, 5);
        UUID noLimite = aluno(admin, admin, "Aluno Fictício");
        UUID cobrancaNoLimite = vencida(noLimite, 5);
        UUID antesDoLimite = aluno(admin, admin, "Aluno Fictício");
        vencida(antesDoLimite, 4);
        UUID duasVencidas = aluno(admin, admin, "Aluno Fictício");
        UUID maisAntiga = vencida(duasVencidas, 9);
        vencida(duasVencidas, 2);

        JsonNode r = pendencias(admin, "");

        assertThat(alunos(r)).containsExactly(duasVencidas.toString(), noLimite.toString());
        JsonNode primeiro = r.get("itens").get(0);
        assertThat(primeiro.get("tipo").asString()).isEqualTo("ATRASO");
        assertThat(primeiro.get("cobrancaId").asString()).isEqualTo(maisAntiga.toString());
        assertThat(primeiro.get("diasDeAtraso").asLong()).isEqualTo(9);
        assertThat(primeiro.get("ultimoLembreteEm").isNull()).isTrue();
        assertThat(r.get("itens").get(1).get("cobrancaId").asString()).isEqualTo(cobrancaNoLimite.toString());
        assertThat(r.get("itens").get(1).get("diasDeAtraso").asLong()).isEqualTo(5);
        assertThat(r.get("total").asLong()).isEqualTo(2);
        assertThat(r.toString()).as("nunca valor, e-mail nem telefone").doesNotContain("valor").doesNotContain("email")
                .doesNotContain("telefone").doesNotContain("Centavos");
    }

    @Test
    void cartaoEARegraPagamentoAtrasadoSaoAMesmaOpcaoEAExcecaoDoAlunoVale() throws Exception {
        avisoDeAtraso(admin, true, 5);
        JsonNode regras = api.get("/regras-de-atencao", admin, 200);
        JsonNode regra = regras.path("regras").get(0);
        assertThat(regra.path("tipo").asString()).isEqualTo("PAGAMENTO_ATRASADO");
        assertThat(regra.path("ativa").asBoolean()).isTrue();
        assertThat(regra.path("limite").asInt()).isEqualTo(5);

        UUID antes = aluno(admin, admin, "Aluno Fictício");
        vencida(antes, 2);
        UUID fora = aluno(admin, admin, "Aluno Fictício");
        vencida(fora, 20);
        String id = regra.path("id").asString();
        api.put("/alunos/" + antes + "/regras-de-atencao/" + id, admin, Map.of("ativa", true, "limite", 2), 200);
        api.put("/alunos/" + fora + "/regras-de-atencao/" + id, admin, Map.of("ativa", false), 200);
        assertThat(alunos(pendencias(admin, ""))).containsExactly(antes.toString());

        api.put("/regras-de-atencao", admin, Map.of("versao", api.get("/regras-de-atencao", admin, 200).path("versao").asLong(),
                "regras", List.of(Map.of("id", id, "tipo", "PAGAMENTO_ATRASADO", "ativa", false, "limite", 7))), 200);
        JsonNode cartao = api.get("/financeiro/lembretes", admin, 200);
        assertThat(cartao.path("atrasoAvisoLigado").asBoolean()).isFalse();
        assertThat(cartao.path("atrasoAvisoDias").asInt()).isEqualTo(7);
        assertThat(pendencias(admin, "").path("itens")).isEmpty();
    }

    // ---- SEM_PAGAMENTO_APOS_LEMBRETE ----

    @Test
    void soOLembreteDepoisEnviadoContaENaoDependeDoAviso() throws Exception {
        UUID enviado = aluno(admin, admin, "Aluno Fictício");
        Instant enviadoEm = lembreteDepois(admin, vencida(enviado, 4), "ENVIADO");
        UUID pendente = aluno(admin, admin, "Aluno Fictício");
        lembreteDepois(admin, vencida(pendente, 4), "PENDENTE");
        UUID falhou = aluno(admin, admin, "Aluno Fictício");
        lembreteDepois(admin, vencida(falhou, 4), "FALHOU");

        JsonNode r = pendencias(admin, "");

        assertThat(alunos(r)).containsExactly(enviado.toString());
        JsonNode item = r.get("itens").get(0);
        assertThat(item.get("tipo").asString()).isEqualTo("SEM_PAGAMENTO_APOS_LEMBRETE");
        assertThat(item.get("diasDeAtraso").asLong()).isEqualTo(4);
        assertThat(Instant.parse(item.get("ultimoLembreteEm").asString())).isEqualTo(enviadoEm);
    }

    @Test
    void comAsDuasCondicoesFicaUmItemSoComACobrancaDoLembreteEOrdenaPorEla() throws Exception {
        avisoDeAtraso(admin, true, 3);
        UUID ambos = aluno(admin, admin, "Aluno Fictício");
        vencida(ambos, 20);
        UUID doLembrete = vencida(ambos, 5);
        lembreteDepois(admin, doLembrete, "ENVIADO");
        UUID dez = aluno(admin, admin, "Aluno Fictício");
        vencida(dez, 10);
        UUID quatro = aluno(admin, admin, "Aluno Fictício");
        vencida(quatro, 4);

        JsonNode r = pendencias(admin, "");

        assertThat(alunos(r)).as("um item por aluno, pelos dias da cobrança do lembrete")
                .containsExactly(dez.toString(), ambos.toString(), quatro.toString());
        JsonNode item = r.get("itens").get(1);
        assertThat(item.get("tipo").asString()).isEqualTo("SEM_PAGAMENTO_APOS_LEMBRETE");
        assertThat(item.get("cobrancaId").asString()).isEqualTo(doLembrete.toString());
        assertThat(item.get("diasDeAtraso").asLong()).isEqualTo(5);
        assertThat(r.get("total").asLong()).isEqualTo(3);
    }

    @Test
    void someAoPagarEAlunoInativoNaoEntra() throws Exception {
        avisoDeAtraso(admin, true, 3);
        UUID pago = aluno(admin, admin, "Aluno Fictício");
        lembreteDepois(admin, vencida(pago, 6), "ENVIADO");
        UUID inativo = aluno(admin, admin, "Aluno Fictício");
        vencida(inativo, 6);
        assertThat(alunos(pendencias(admin, ""))).containsExactlyInAnyOrder(pago.toString(), inativo.toString());

        contrato.baixar(contrato.cobrancas(pago).get(0));
        api.patch("/alunos/" + inativo + "/situacao", admin, Map.of("ativo", false), 200);

        assertThat(pendencias(admin, "").get("itens")).isEmpty();
    }

    // ---- Escopo, permissão e isolamento ----

    @Test
    void meusFiltraPeloResponsavelComoOsInadimplentes() throws Exception {
        avisoDeAtraso(admin, true, 3);
        JsonNode leitor = contrato.membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        UUID doAdmin = aluno(admin, admin, "Aluno Fictício");
        vencida(doAdmin, 7);
        UUID doLeitor = aluno(admin, leitor, "Aluno Fictício");
        vencida(doLeitor, 7);

        assertThat(alunos(pendencias(admin, "?meus=false"))).containsExactlyInAnyOrder(doAdmin.toString(), doLeitor.toString());
        assertThat(alunos(pendencias(admin, "?meus=true"))).containsExactly(doAdmin.toString());
        assertThat(alunos(pendencias(leitor, "?meus=true"))).containsExactly(doLeitor.toString());
    }

    @Test
    void semAsDuasPermissoesDeLeituraDa403() throws Exception {
        api.get(ROTA, contrato.membro(Set.of("ALUNO_LER")), 403);
        api.get(ROTA, contrato.membro(Set.of("FINANCEIRO_LER", "ALUNO_LER")), 200);
        api.get(ROTA, null, 401);
    }

    @Test
    void outraConsultoriaNaoVeNemMisturaPendencias() throws Exception {
        avisoDeAtraso(admin, true, 3);
        UUID meu = aluno(admin, admin, "Aluno Fictício");
        lembreteDepois(admin, vencida(meu, 8), "ENVIADO");
        JsonNode outro = api.novoTreinador();
        UUID doOutro = aluno(outro, outro, "Aluno Fictício");
        vencidas(outro, List.of(doOutro), 8);

        assertThat(alunos(pendencias(admin, ""))).containsExactly(meu.toString());
        assertThat(pendencias(outro, "").get("itens")).as("o aviso de atraso é da outra consultoria").isEmpty();
        avisoDeAtraso(outro, true, 3);
        assertThat(alunos(pendencias(outro, ""))).containsExactly(doOutro.toString());
    }

    // ---- Ordem e teto ----

    @Test
    void ateCinquentaItensComOTotalDeTodosEMaisAtrasadosPrimeiro() throws Exception {
        avisoDeAtraso(admin, true, 1);
        List<UUID> recentes = new ArrayList<>();
        for (int i = 0; i < 50; i++) {
            recentes.add(aluno(admin, admin, "Aluno Fictício"));
        }
        vencidas(admin, recentes, 2);
        UUID maisAtrasado = aluno(admin, admin, "Aluno Fictício");
        vencida(maisAtrasado, 40);

        JsonNode r = pendencias(admin, "");

        assertThat(r.get("itens")).hasSize(50);
        assertThat(r.get("total").asLong()).isEqualTo(51);
        assertThat(r.get("itens").get(0).get("alunoId").asString()).isEqualTo(maisAtrasado.toString());
        assertThat(r.get("itens").get(0).get("diasDeAtraso").asLong()).isEqualTo(40);
    }
}
