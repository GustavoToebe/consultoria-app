package br.com.treinos.api.marcacaodieta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Marcação da dieta por refeição: lote idempotente, o último a chegar vence, recusas, preferência, isolamento, permissões da
 * equipe, exportação e anonimização. Dados fictícios.
 */
@AutoConfigureMockMvc
class MarcacaoDaDietaIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Aluno Marcação Fictício";
    private static final String ROTA = "/aluno/marcacoes-da-dieta";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, NOME);
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    @Test
    void loteAceitoERelidoComMacrosPorRefeicao() throws Exception {
        var lote = List.of(registro(UUID.randomUUID(), hoje, List.of(marcada("r1", 311.8, 31.4)),
                List.of(refeicao("r1", "Refeição 1", 2), refeicao("r2", "Refeição 2", 3)), Instant.now()));

        assertThat(situacoes(enviar(lote))).containsExactly("ACEITO");
        // A fila do aparelho repete até confirmar: o reenvio não duplica nem muda nada.
        assertThat(situacoes(enviar(lote))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(1);
        // A coluna legada (por item) não é escrita: fica no default.
        assertThat(jdbc.queryForObject("select marcados::text from marcacao_da_dieta where aluno_id = ?", String.class, alunoId))
                .isEqualTo("[]");

        JsonNode lido = api.get(ROTA, aluno, 200);
        assertThat(lido.get("ativa").asBoolean()).isTrue();
        assertThat(lido.get("dias")).hasSize(1);
        JsonNode dia = lido.get("dias").get(0);
        assertThat(dia.get("data").asString()).isEqualTo(hoje.toString());
        assertThat(dia.has("id")).isFalse();
        assertThat(dia.has("marcados")).isFalse();
        assertThat(dia.get("refeicoesMarcadas")).hasSize(1);
        assertThat(dia.get("refeicoesMarcadas").get(0).get("refeicaoUid").asString()).isEqualTo("r1");
        assertThat(dia.get("refeicoesMarcadas").get(0).get("proteina").decimalValue()).isEqualByComparingTo("31.4");
        assertThat(dia.get("refeicoesMarcadas").get(0).get("kcal").decimalValue()).isEqualByComparingTo("311.8");
        assertThat(dia.get("refeicoes")).hasSize(2);
        assertThat(dia.get("refeicoes").get(1).get("itens").asInt()).isEqualTo(3);
    }

    @Test
    void reenvioMaisNovoSobrescreveODiaEMaisAntigoEIgnorado() throws Exception {
        UUID id = UUID.randomUUID();
        Instant primeiro = Instant.now().minusSeconds(60);
        List<Map<String, Object>> refeicoes = List.of(refeicao("r1", "Refeição 1", 2), refeicao("r2", "Refeição 2", 2));

        enviar(List.of(registro(id, hoje, List.of(marcada("r1", 100, 10), marcada("r2", 200, 20)), refeicoes, primeiro)));
        // Desmarcar uma refeição é o mesmo registro (o dia inteiro é regravado).
        assertThat(situacoes(enviar(List.of(registro(id, hoje, List.of(marcada("r1", 100, 10)), refeicoes,
                primeiro.plusSeconds(30)))))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        assertThat(api.get(ROTA, aluno, 200).get("dias").get(0).get("refeicoesMarcadas")).hasSize(1);

        // Um envio mais antigo que chega atrasado não volta o dia.
        assertThat(situacoes(enviar(List.of(registro(id, hoje, List.of(), refeicoes, primeiro.plusSeconds(10))))))
                .containsExactly("IGNORADO_ANTIGO");
        assertThat(api.get(ROTA, aluno, 200).get("dias").get(0).get("refeicoesMarcadas")).hasSize(1);

        // Outro id para o mesmo dia (outro aparelho) cai na mesma linha pela chave.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje, List.of(), refeicoes, Instant.now())))))
                .containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        assertThat(api.get(ROTA, aluno, 200).get("dias").get(0).get("refeicoesMarcadas")).isEmpty();
    }

    @Test
    void recusasSemDerrubarOLoteESemEcoDoConteudo() throws Exception {
        List<Map<String, Object>> treze = new ArrayList<>();
        for (int i = 0; i < 13; i++) {
            treze.add(refeicao("r" + i, "Refeição", 1));
        }
        List<Map<String, Object>> trezeMarcadas = new ArrayList<>();
        for (int i = 0; i < 13; i++) {
            trezeMarcadas.add(marcada("marcada-" + i, 1, 1));
        }
        Map<String, Object> semMarcadas = registro(UUID.randomUUID(), hoje.minusDays(2), List.of(), List.of(), Instant.now());
        semMarcadas.remove("refeicoesMarcadas");
        var ok = List.of(refeicao("r1", "Refeição 1", 1));
        JsonNode resposta = enviar(List.of(
                registro(UUID.randomUUID(), hoje, List.of(marcada("r1", 1, 1)), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.plusDays(1), List.of(), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(61), List.of(), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(3), List.of(marcada("r1", 1, 1), marcada("r1", 2, 2)), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(4), trezeMarcadas, ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(5), List.of(marcada("r1", -1, 1)), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(6), List.of(marcada("r1", 100_000, 1)), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(7), List.of(), treze, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(8), List.of(), List.of(refeicao("r1", "Refeição 1", 61)), Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(9), List.of(), ok, Instant.now().plusSeconds(3 * 86400L)),
                semMarcadas));

        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO",
                "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).contains("ainda não chegou");
        assertThat(resposta.get("resultados").get(2).get("motivo").asString()).contains("60 dias");
        assertThat(resposta.get("resultados").get(3).get("motivo").asString()).contains("repetida");
        assertThat(resposta.get("resultados").get(10).get("motivo").asString()).isEqualTo("Registro incompleto.");
        assertThat(resposta.toString()).doesNotContain("marcada-");
        assertThat(contar()).isEqualTo(1);

        // O limite de 60 dias para trás ainda vale; 12 refeições marcadas cabem.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje.minusDays(60),
                trezeMarcadas.subList(0, 12), ok, Instant.now()))))).containsExactly("ACEITO");
    }

    @Test
    void idDeOutroAlunoERecusadoECadaUmSoVeOProprio() throws Exception {
        JsonNode outro = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Outro Aluno Marcação Fictício"));
        UUID idDoOutro = UUID.randomUUID();
        var ok = List.of(refeicao("r1", "Refeição 1", 1));
        assertThat(situacoes(api.post(ROTA, outro, Map.of("registros", List.of(registro(idDoOutro, hoje,
                List.of(marcada("r1", 100, 10)), ok, Instant.now().minusSeconds(20)))), 200))).containsExactly("ACEITO");

        JsonNode colisao = enviar(List.of(registro(idDoOutro, hoje, List.of(), ok, Instant.now())));
        assertThat(situacoes(colisao)).containsExactly("RECUSADO");
        assertThat(colisao.get("resultados").get(0).get("motivo").asString()).contains("já usado");

        assertThat(api.get(ROTA, aluno, 200).get("dias")).isEmpty();
        assertThat(api.get(ROTA, outro, 200).get("dias").get(0).get("refeicoesMarcadas")).hasSize(1);
    }

    @Test
    void preferenciaSemLinhaELigadaDesligarLigarEUltimoVence() throws Exception {
        assertThat(api.get(ROTA, aluno, 200).get("ativa").asBoolean()).isTrue();

        Instant t = Instant.now().minusSeconds(60);
        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", false, "alteradoNoAparelhoEm", t.toString()), 204);
        assertThat(api.get(ROTA, aluno, 200).get("ativa").asBoolean()).isFalse();

        // Um envio mais antigo que chega atrasado não desfaz.
        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", true, "alteradoNoAparelhoEm", t.minusSeconds(10).toString()), 204);
        assertThat(api.get(ROTA, aluno, 200).get("ativa").asBoolean()).isFalse();

        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", true, "alteradoNoAparelhoEm", t.plusSeconds(10).toString()), 204);
        assertThat(api.get(ROTA, aluno, 200).get("ativa").asBoolean()).isTrue();

        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", false, "alteradoNoAparelhoEm", Instant.now().plusSeconds(3 * 86400L).toString()), 400);
        api.put(ROTA + "/preferencia", aluno, Map.of("alteradoNoAparelhoEm", t.toString()), 400);
        api.put(ROTA + "/preferencia", treinador, Map.of("ativa", false, "alteradoNoAparelhoEm", t.toString()), 403);
    }

    @Test
    void treinadorLeComAPermissaoSensivelEOutraConsultoriaRecebe404() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, List.of(marcada("r1", 100, 10)),
                List.of(refeicao("r1", "Refeição 1", 1)), Instant.now())));
        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", false, "alteradoNoAparelhoEm", Instant.now().toString()), 204);

        JsonNode lido = api.get("/alunos/" + alunoId + "/marcacoes-da-dieta", treinador, 200);
        assertThat(lido.get("ativa").asBoolean()).isFalse();
        assertThat(lido.get("dias")).hasSize(1);

        api.get("/alunos/" + alunoId + "/marcacoes-da-dieta", api.novoTreinador(), 404);
        api.get("/alunos/" + alunoId + "/marcacoes-da-dieta", null, 401);

        UUID usuario = UUID.fromString(treinador.path("usuario").path("id").asString());
        // O Assistente lê registros, mas não tem ALUNO_SENSIVEL_LER: o que o aluno comeu é dado de dieta.
        jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                + " and p.nome='Assistente'", usuario);
        try {
            api.get("/alunos/" + alunoId + "/marcacoes-da-dieta", treinador, 403);
        } finally {
            jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                    + " and p.nome='Administrador'", usuario);
        }
    }

    @Test
    void periodoDaLeituraEPapeis() throws Exception {
        var ok = List.of(refeicao("r1", "Refeição 1", 1));
        enviar(List.of(
                registro(UUID.randomUUID(), hoje, List.of(), ok, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(30), List.of(), ok, Instant.now())));

        // Sem parâmetros: os últimos 7 dias.
        assertThat(api.get(ROTA, aluno, 200).get("dias")).hasSize(1);
        assertThat(api.get(ROTA + "?de=" + hoje.minusDays(40) + "&ate=" + hoje, aluno, 200).get("dias")).hasSize(2);
        api.get(ROTA + "?de=" + hoje.minusDays(400) + "&ate=" + hoje, aluno, 400);
        api.get(ROTA + "?de=" + hoje + "&ate=" + hoje.minusDays(1), aluno, 400);

        List<Map<String, Object>> grande = new ArrayList<>();
        for (int i = 0; i < 101; i++) {
            grande.add(registro(UUID.randomUUID(), hoje, List.of(), ok, Instant.now()));
        }
        api.post(ROTA, aluno, Map.of("registros", grande), 400);

        api.post(ROTA, treinador, Map.of("registros", List.of()), 403);
        api.get(ROTA, treinador, 403);
        api.post(ROTA, null, Map.of("registros", List.of()), 401);
        api.get("/alunos/" + alunoId + "/marcacoes-da-dieta", aluno, 403);
    }

    @Test
    void exportacaoLevaAMarcacao() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, List.of(marcada("r1", 100, 10)),
                List.of(refeicao("r1", "Refeição 1", 1)), Instant.now())));
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        JsonNode dados = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(dados.get("marcacoesDaDieta").get("itens")).hasSize(1);
        assertThat(dados.get("marcacoesDaDieta").get("itens").get(0).get("refeicoesMarcadas")).hasSize(1);
        assertThat(dados.get("secoesOmitidas").toString()).doesNotContain("marcacoesDaDieta");
    }

    @Test
    void anonimizarApagaAMarcacaoEAPreferencia() throws Exception {
        semearMarcacaoEPreferencia();
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(contar()).isZero();
        assertThat(contarPreferencias()).isZero();
    }

    @Test
    void excluirMinhaContaApagaAMarcacaoEAPreferencia() throws Exception {
        semearMarcacaoEPreferencia();
        api.post("/aluno/conta/excluir", aluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(contar()).isZero();
        assertThat(contarPreferencias()).isZero();
    }

    private void semearMarcacaoEPreferencia() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, List.of(marcada("r1", 100, 10)),
                List.of(refeicao("r1", "Refeição 1", 1)), Instant.now())));
        api.put(ROTA + "/preferencia", aluno, Map.of("ativa", false, "alteradoNoAparelhoEm", Instant.now().toString()), 204);
        assertThat(contar()).isEqualTo(1);
        assertThat(contarPreferencias()).isEqualTo(1);
    }

    private static Map<String, Object> marcada(String refeicao, Number kcal, Number proteina) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("refeicaoUid", refeicao);
        m.put("kcal", kcal);
        m.put("proteina", proteina);
        m.put("carboidrato", null);
        m.put("gordura", 5);
        return m;
    }

    private static Map<String, Object> refeicao(String uid, String nome, int itens) {
        return new LinkedHashMap<>(Map.of("uid", uid, "nome", nome, "itens", itens));
    }

    private static Map<String, Object> registro(UUID id, LocalDate data, List<Map<String, Object>> marcadas,
                                                List<Map<String, Object>> refeicoes, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("data", data.toString());
        r.put("refeicoesMarcadas", marcadas);
        r.put("refeicoes", refeicoes);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    private JsonNode enviar(List<Map<String, Object>> registros) throws Exception {
        return api.post(ROTA, aluno, Map.of("registros", registros), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }

    private int contar() {
        Integer n = jdbc.queryForObject("select count(*) from marcacao_da_dieta where aluno_id = ?", Integer.class, alunoId);
        return n == null ? 0 : n;
    }

    private int contarPreferencias() {
        Integer n = jdbc.queryForObject("select count(*) from preferencia_de_marcacao where aluno_id = ?", Integer.class, alunoId);
        return n == null ? 0 : n;
    }
}
