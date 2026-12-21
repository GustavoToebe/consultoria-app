package br.com.treinos.api.agua;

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
 * Água do dia marcada pelo aluno: idempotência, o último a chegar vence, dias aceitos, isolamento, permissões da equipe,
 * exportação e anonimização. Dados fictícios.
 */
@AutoConfigureMockMvc
class AguaDoDiaIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Aluno Água Fictício";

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
    void marcarEReenviarNaoDuplicaEOGetDevolveOsMililitros() throws Exception {
        var lote = List.of(registro(UUID.randomUUID(), hoje, 750, Instant.now()));

        assertThat(situacoes(enviar(lote))).containsExactly("ACEITO");
        // A fila do aparelho repete até confirmar: o reenvio não duplica nem muda nada.
        assertThat(situacoes(enviar(lote))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(1);

        JsonNode lidos = api.get("/aluno/agua", aluno, 200);
        assertThat(lidos).hasSize(1);
        assertThat(lidos.get(0).get("data").asString()).isEqualTo(hoje.toString());
        assertThat(lidos.get(0).get("aguaMl").asInt()).isEqualTo(750);
        assertThat(lidos.get(0).has("id")).isFalse();
    }

    @Test
    void tirarUmCopoEOMesmoRegistroEOUltimoAChegarVence() throws Exception {
        UUID id = UUID.randomUUID();
        Instant primeiro = Instant.now().minusSeconds(60);

        enviar(List.of(registro(id, hoje, 1000, primeiro)));
        assertThat(situacoes(enviar(List.of(registro(id, hoje, 750, primeiro.plusSeconds(30)))))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        assertThat(api.get("/aluno/agua", aluno, 200).get(0).get("aguaMl").asInt()).isEqualTo(750);

        // Zero é zero (o aluno tirou todos os copos), não some.
        enviar(List.of(registro(id, hoje, 0, primeiro.plusSeconds(40))));
        assertThat(api.get("/aluno/agua", aluno, 200).get(0).get("aguaMl").asInt()).isZero();

        // Um envio mais antigo que chega atrasado não volta o valor.
        assertThat(situacoes(enviar(List.of(registro(id, hoje, 2000, primeiro.plusSeconds(10))))))
                .containsExactly("IGNORADO_ANTIGO");
        assertThat(api.get("/aluno/agua", aluno, 200).get(0).get("aguaMl").asInt()).isZero();

        // Outro id para o mesmo dia (outro aparelho) cai na mesma linha pela chave.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje, 500, Instant.now()))))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        assertThat(api.get("/aluno/agua", aluno, 200).get(0).get("aguaMl").asInt()).isEqualTo(500);
    }

    @Test
    void diaFuturoDiaAntigoValorForaEIncompletoSaoRecusadosSemDerrubarOLote() throws Exception {
        Map<String, Object> semAgua = registro(UUID.randomUUID(), hoje.minusDays(2), 250, Instant.now());
        semAgua.remove("aguaMl");
        JsonNode resposta = enviar(List.of(
                registro(UUID.randomUUID(), hoje, 250, Instant.now()),
                registro(UUID.randomUUID(), hoje.plusDays(1), 250, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(61), 250, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(3), 20_250, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(4), -250, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(5), 250, Instant.now().plusSeconds(3 * 86400L)),
                semAgua));

        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).contains("ainda não chegou");
        assertThat(resposta.get("resultados").get(2).get("motivo").asString()).contains("60 dias");
        assertThat(resposta.get("resultados").get(6).get("motivo").asString()).isEqualTo("Registro incompleto.");
        assertThat(contar()).isEqualTo(1);

        // O limite de 60 dias para trás ainda vale.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje.minusDays(60), 250, Instant.now())))))
                .containsExactly("ACEITO");
    }

    @Test
    void idDeOutroAlunoERecusadoECadaUmSoVeOProprio() throws Exception {
        UUID outroAlunoId = api.criarAluno(treinador, "Outro Aluno Água Fictício");
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        UUID idDoOutro = UUID.randomUUID();
        assertThat(situacoes(api.post("/aluno/agua", outro,
                Map.of("registros", List.of(registro(idDoOutro, hoje, 1000, Instant.now().minusSeconds(20)))), 200)))
                .containsExactly("ACEITO");

        // O aluno A reaproveita o id de B com o próprio dia: recusado, o registro de B não muda.
        JsonNode colisao = enviar(List.of(registro(idDoOutro, hoje, 250, Instant.now())));
        assertThat(situacoes(colisao)).containsExactly("RECUSADO");
        assertThat(colisao.get("resultados").get(0).get("motivo").asString()).contains("já usado");

        assertThat(api.get("/aluno/agua", aluno, 200)).isEmpty();
        assertThat(api.get("/aluno/agua", outro, 200).get(0).get("aguaMl").asInt()).isEqualTo(1000);
    }

    @Test
    void treinadorLeComAPermissaoSensivelEOutraConsultoriaRecebe404() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, 1500, Instant.now())));

        JsonNode lidos = api.get("/alunos/" + alunoId + "/agua", treinador, 200);
        assertThat(lidos).hasSize(1);
        assertThat(lidos.get(0).get("aguaMl").asInt()).isEqualTo(1500);

        api.get("/alunos/" + alunoId + "/agua", api.novoTreinador(), 404);
        api.get("/alunos/" + alunoId + "/agua", null, 401);

        UUID usuario = UUID.fromString(treinador.path("usuario").path("id").asString());
        // O Assistente lê registros, mas não tem ALUNO_SENSIVEL_LER: a água é dado de dieta.
        jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                + " and p.nome='Assistente'", usuario);
        try {
            api.get("/alunos/" + alunoId + "/agua", treinador, 403);
        } finally {
            jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                    + " and p.nome='Administrador'", usuario);
        }
    }

    @Test
    void periodoDaLeitura() throws Exception {
        enviar(List.of(
                registro(UUID.randomUUID(), hoje, 250, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(30), 500, Instant.now())));

        // Sem parâmetros: os últimos 7 dias.
        assertThat(api.get("/aluno/agua", aluno, 200)).hasSize(1);
        assertThat(api.get("/aluno/agua?de=" + hoje.minusDays(40) + "&ate=" + hoje, aluno, 200)).hasSize(2);
        api.get("/aluno/agua?de=" + hoje.minusDays(400) + "&ate=" + hoje, aluno, 400);
        api.get("/aluno/agua?de=" + hoje + "&ate=" + hoje.minusDays(1), aluno, 400);
    }

    @Test
    void loteGrandeERotasDoAlunoSoParaOAluno() throws Exception {
        List<Map<String, Object>> grande = new ArrayList<>();
        for (int i = 0; i < 301; i++) {
            grande.add(registro(UUID.randomUUID(), hoje, 250, Instant.now()));
        }
        api.post("/aluno/agua", aluno, Map.of("registros", grande), 400);
        assertThat(contar()).isZero();

        api.post("/aluno/agua", treinador, Map.of("registros", List.of()), 403);
        api.get("/aluno/agua", treinador, 403);
        api.post("/aluno/agua", null, Map.of("registros", List.of()), 401);
        // A rota da equipe não serve para o aluno, nem para a própria água.
        api.get("/alunos/" + alunoId + "/agua", aluno, 403);
    }

    @Test
    void exportacaoLevaAAgua() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, 1250, Instant.now())));
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        JsonNode dados = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(dados.get("agua").get("itens")).hasSize(1);
        assertThat(dados.get("agua").get("itens").get(0).get("aguaMl").asInt()).isEqualTo(1250);
        assertThat(dados.get("secoesOmitidas").toString()).doesNotContain("agua");
    }

    @Test
    void anonimizarApagaAAgua() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, 1250, Instant.now())));
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(contar()).isZero();
    }

    @Test
    void excluirMinhaContaApagaAAgua() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, 1250, Instant.now())));
        api.post("/aluno/conta/excluir", aluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(contar()).isZero();
    }

    // ---------- marcações do dia (V165) ----------

    @Test
    void marcacoesSomamNoTotalESaemNaLeituraERemoverUmaAtualizaOTotal() throws Exception {
        UUID dia = UUID.randomUUID();
        Instant t = Instant.now().minusSeconds(120);
        var a = marcacao("m1", t.minusSeconds(60), 250);
        var b = marcacao("m2", t, 500);

        // Com marcações o aguaMl pode ir omitido: o total é a soma.
        assertThat(situacoes(enviar(List.of(registroCom(dia, hoje, null, List.of(a, b), t))))).containsExactly("ACEITO");
        JsonNode lido = api.get("/aluno/agua", aluno, 200).get(0);
        assertThat(lido.get("aguaMl").asInt()).isEqualTo(750);
        assertThat(lido.get("registros")).hasSize(2);
        assertThat(lido.get("registros").get(0).get("id").asString()).isEqualTo("m1");
        assertThat(lido.get("registros").get(1).get("ml").asInt()).isEqualTo(500);
        assertThat(Instant.parse(lido.get("registros").get(1).get("hora").asString())).isEqualTo(t);

        // Remover a primeira marcação = o mesmo dia com uma a menos (o último a chegar vence).
        assertThat(situacoes(enviar(List.of(registroCom(dia, hoje, 500, List.of(b), t.plusSeconds(5)))))).containsExactly("ACEITO");
        lido = api.get("/aluno/agua", aluno, 200).get(0);
        assertThat(lido.get("aguaMl").asInt()).isEqualTo(500);
        assertThat(lido.get("registros")).hasSize(1);

        // Tirar todas: zero é zero e a lista fica vazia.
        enviar(List.of(registroCom(dia, hoje, 0, List.of(), t.plusSeconds(9))));
        lido = api.get("/aluno/agua", aluno, 200).get(0);
        assertThat(lido.get("aguaMl").asInt()).isZero();
        assertThat(lido.get("registros")).isEmpty();
    }

    @Test
    void aparelhoAntigoSoComOTotalNaoZeraAsMarcacoesEDiaSoComTotalLeVazio() throws Exception {
        UUID dia = UUID.randomUUID();
        Instant t = Instant.now().minusSeconds(60);
        enviar(List.of(registroCom(dia, hoje, 250, List.of(marcacao("m1", t, 250)), t)));

        // Envio no formato antigo (sem "registros"): o total muda, as marcações guardadas ficam.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje, 750, t.plusSeconds(10)))))).containsExactly("ACEITO");
        JsonNode lido = api.get("/aluno/agua", aluno, 200).get(0);
        assertThat(lido.get("aguaMl").asInt()).isEqualTo(750);
        assertThat(lido.get("registros")).hasSize(1);

        // Dia que só teve total (sem marcações): "registros" vem vazio, nunca ausente.
        enviar(List.of(registro(UUID.randomUUID(), hoje.minusDays(1), 500, t)));
        JsonNode ontem = api.get("/aluno/agua", aluno, 200).get(1);
        assertThat(ontem.get("aguaMl").asInt()).isEqualTo(500);
        assertThat(ontem.get("registros")).isEmpty();
    }

    @Test
    void marcacoesInvalidasSaoRecusadasSemDerrubarOLote() throws Exception {
        Instant t = Instant.now();
        List<Map<String, Object>> cem = new ArrayList<>();
        for (int i = 0; i < 101; i++) {
            cem.add(marcacao("m" + i, t, 100));
        }
        List<Map<String, Object>> vinte = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            vinte.add(marcacao("g" + i, t, 5000));
        }
        vinte.add(marcacao("g5", t, 1));
        Map<String, Object> semHora = marcacao("m1", t, 250);
        semHora.remove("hora");

        JsonNode r = enviar(List.of(
                registroCom(UUID.randomUUID(), hoje, null, List.of(marcacao("m1", t, 250)), t),
                registroCom(UUID.randomUUID(), hoje.minusDays(1), null, List.of(marcacao("m1", t, 0)), t),
                registroCom(UUID.randomUUID(), hoje.minusDays(2), null, List.of(marcacao("m1", t, 5001)), t),
                registroCom(UUID.randomUUID(), hoje.minusDays(3), null, List.of(marcacao("m1", t, 100), marcacao("m1", t, 100)), t),
                registroCom(UUID.randomUUID(), hoje.minusDays(4), null, cem, t),
                registroCom(UUID.randomUUID(), hoje.minusDays(5), null, vinte, t),
                registroCom(UUID.randomUUID(), hoje.minusDays(6), 999, List.of(marcacao("m1", t, 250)), t),
                registroCom(UUID.randomUUID(), hoje.minusDays(7), null, List.of(semHora), t)));

        assertThat(situacoes(r)).containsExactly("ACEITO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO");
        assertThat(r.get("resultados").get(3).get("motivo").asString()).contains("repetida");
        assertThat(r.get("resultados").get(6).get("motivo").asString()).contains("não bate");
        assertThat(contar()).isEqualTo(1);
    }

    @Test
    void exportacaoELeituraDaEquipeLevamAsMarcacoes() throws Exception {
        enviar(List.of(registroCom(UUID.randomUUID(), hoje, null, List.of(marcacao("m1", Instant.now(), 300)), Instant.now())));
        assertThat(api.get("/alunos/" + alunoId + "/agua", treinador, 200).get(0).get("registros")).hasSize(1);
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        JsonNode dados = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(dados.get("agua").get("itens").get(0).get("registros").get(0).get("ml").asInt()).isEqualTo(300);
    }

    // ---------- recipientes e meta (preferência, V165) ----------

    @Test
    void semPreferenciaGravadaVemOPadraoDeFabrica() throws Exception {
        JsonNode p = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(p.get("recipientes")).hasSize(2);
        assertThat(p.get("recipientes").get(0).get("nome").asString()).isEqualTo("Copo");
        assertThat(p.get("recipientes").get(0).get("ml").asInt()).isEqualTo(250);
        assertThat(p.get("recipientes").get(1).get("nome").asString()).isEqualTo("Garrafa");
        assertThat(p.get("recipientes").get(1).get("ml").asInt()).isEqualTo(500);
        assertThat(p.get("metaMl").isNull()).isTrue();
        assertThat(contarPreferencias()).isZero();
    }

    @Test
    void criarEditarRemoverEReordenarRecipientesEMeta() throws Exception {
        Instant t = Instant.now().minusSeconds(60);
        var copo = recipiente("c1", "  Copo grande  ", 300);
        var garrafa = recipiente("g1", "Garrafa", 500);
        var squeeze = recipiente("s1", "Squeeze", 750);

        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(copo, garrafa, squeeze), 3000, t), 204);
        JsonNode p = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(p.get("recipientes").valueStream().map(r -> r.get("id").asString())).containsExactly("c1", "g1", "s1");
        assertThat(p.get("recipientes").get(0).get("nome").asString()).isEqualTo("Copo grande");
        assertThat(p.get("metaMl").asInt()).isEqualTo(3000);

        // Reordenar, editar e remover: a lista inteira é regravada (o último a chegar vence).
        var editado = recipiente("s1", "Squeeze", 800);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(editado, copo), null, t.plusSeconds(10)), 204);
        p = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(p.get("recipientes").valueStream().map(r -> r.get("id").asString())).containsExactly("s1", "c1");
        assertThat(p.get("recipientes").get(0).get("ml").asInt()).isEqualTo(800);
        assertThat(p.get("metaMl").isNull()).isTrue();

        // Envio mais antigo que chega atrasado é ignorado sem erro.
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(garrafa), 2000, t.plusSeconds(5)), 204);
        assertThat(api.get("/aluno/agua/preferencia", aluno, 200).get("recipientes")).hasSize(2);

        // Remover todos é permitido (sobra "Outro valor") e não volta ao padrão de fábrica.
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(), 2000, t.plusSeconds(20)), 204);
        p = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(p.get("recipientes")).isEmpty();
        assertThat(p.get("metaMl").asInt()).isEqualTo(2000);
        assertThat(contarPreferencias()).isEqualTo(1);
    }

    @Test
    void preferenciaInvalidaRecebe400() throws Exception {
        Instant t = Instant.now();
        var ok = recipiente("a", "Copo", 250);
        // 4º recipiente.
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok, recipiente("b", "B", 1), recipiente("c", "C", 1), recipiente("d", "D", 1)), null, t), 400);
        // Nome vazio, só espaços, longo demais; tamanho zero, negativo, acima de 5 L e ausente; id repetido ou ausente.
        for (Map<String, Object> ruim : List.of(
                recipiente("a", "", 250), recipiente("a", "   ", 250), recipiente("a", "x".repeat(31), 250),
                recipiente("a", "Copo", 0), recipiente("a", "Copo", -5), recipiente("a", "Copo", 5001), recipiente("", "Copo", 250))) {
            api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ruim), null, t), 400);
        }
        Map<String, Object> semMl = recipiente("a", "Copo", 250);
        semMl.remove("ml");
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(semMl), null, t), 400);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok, recipiente("a", "Outro", 100)), null, t), 400);
        // Meta fora de 500..10000 e horário do aparelho no futuro.
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok), 499, t), 400);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok), 10_001, t), 400);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok), null, t.plusSeconds(3 * 86400L)), 400);
        // Limites exatos valem.
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(recipiente("a", "x".repeat(30), 5000)), 500, t), 204);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(ok), 10_000, t.plusSeconds(1)), 204);
        assertThat(contarPreferencias()).isEqualTo(1);
    }

    @Test
    void preferenciaEPorAlunoEApenasDoAluno() throws Exception {
        UUID outroId = api.criarAluno(treinador, "Outro Aluno Água Fictício");
        JsonNode outro = api.convidarEEntrar(treinador, outroId);
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(recipiente("a", "Meu copo", 200)), 4000, Instant.now()), 204);

        assertThat(api.get("/aluno/agua/preferencia", outro, 200).get("recipientes").get(0).get("nome").asString()).isEqualTo("Copo");
        assertThat(api.get("/aluno/agua/preferencia", outro, 200).get("metaMl").isNull()).isTrue();
        api.get("/aluno/agua/preferencia", treinador, 403);
        api.put("/aluno/agua/preferencia", treinador, preferencia(List.of(), null, Instant.now()), 403);
        api.get("/aluno/agua/preferencia", null, 401);
        api.put("/aluno/agua/preferencia", null, preferencia(List.of(), null, Instant.now()), 401);
    }

    @Test
    void exportacaoLevaAPreferenciaEAnonimizarEExcluirContaApagam() throws Exception {
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        JsonNode antes = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(antes.get("preferenciaDeAgua").get("itens")).isEmpty(); // o padrão de fábrica não é dado do aluno

        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(recipiente("a", "Meu copo", 200)), 4000, Instant.now()), 204);
        resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        JsonNode dados = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(dados.get("preferenciaDeAgua").get("itens").get(0).get("metaMl").asInt()).isEqualTo(4000);
        assertThat(dados.get("secoesOmitidas").toString()).doesNotContain("preferenciaDeAgua");

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(contarPreferencias()).isZero();
    }

    @Test
    void excluirMinhaContaApagaAPreferencia() throws Exception {
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(recipiente("a", "Meu copo", 200)), 4000, Instant.now()), 204);
        api.post("/aluno/conta/excluir", aluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(contarPreferencias()).isZero();
    }

    // ---------- meta do treinador no cadastro (V167) ----------

    @Test
    void treinadorDefineLeERemoveAMetaEOAlunoAVeSoParaLeitura() throws Exception {
        String rota = "/alunos/" + alunoId + "/agua/meta";
        assertThat(api.get(rota, treinador, 200).get("metaMl").isNull()).isTrue();
        assertThat(api.get("/aluno/agua/preferencia", aluno, 200).get("metaDoTreinadorMl").isNull()).isTrue();

        JsonNode definida = api.put(rota, treinador, Map.of("metaMl", 2500), 200);
        assertThat(definida.get("metaMl").asInt()).isEqualTo(2500);
        assertThat(api.get(rota, treinador, 200).get("metaMl").asInt()).isEqualTo(2500);
        JsonNode preferencia = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(preferencia.get("metaDoTreinadorMl").asInt()).isEqualTo(2500);
        assertThat(preferencia.get("metaMl").isNull()).isTrue(); // a do aluno é outra coisa

        // O aluno grava a própria meta e a do treinador não muda (o PUT da preferência não a toca).
        api.put("/aluno/agua/preferencia", aluno, preferencia(List.of(recipiente("a", "Meu copo", 200)), 4000, Instant.now()), 204);
        preferencia = api.get("/aluno/agua/preferencia", aluno, 200);
        assertThat(preferencia.get("metaMl").asInt()).isEqualTo(4000);
        assertThat(preferencia.get("metaDoTreinadorMl").asInt()).isEqualTo(2500);

        // Troca de valor e remoção; remover de novo é 204 sem efeito.
        assertThat(api.put(rota, treinador, Map.of("metaMl", 3000), 200).get("metaMl").asInt()).isEqualTo(3000);
        api.delete(rota, treinador, 204);
        api.delete(rota, treinador, 204);
        assertThat(api.get(rota, treinador, 200).get("metaMl").isNull()).isTrue();
        assertThat(api.get("/aluno/agua/preferencia", aluno, 200).get("metaDoTreinadorMl").isNull()).isTrue();
        assertThat(contarMetasDoTreinador()).isZero();
    }

    @Test
    void putDaMetaEIdempotenteEAuditoriaSoQuandoMudaSemOValor() throws Exception {
        String rota = "/alunos/" + alunoId + "/agua/meta";
        api.put(rota, treinador, Map.of("metaMl", 2500), 200);
        Object primeiraGravacao = jdbc.queryForObject("select atualizada_em from meta_de_agua_do_aluno where aluno_id = ?", Object.class, alunoId);
        api.put(rota, treinador, Map.of("metaMl", 2500), 200); // mesmo valor: nada a gravar
        assertThat(jdbc.queryForObject("select atualizada_em from meta_de_agua_do_aluno where aluno_id = ?", Object.class, alunoId))
                .isEqualTo(primeiraGravacao);
        assertThat(contarMetasDoTreinador()).isEqualTo(1);
        assertThat(auditorias("AGUA_META_ALTERADA")).hasSize(1);

        api.put(rota, treinador, Map.of("metaMl", 2600), 200);
        api.delete(rota, treinador, 204);
        api.delete(rota, treinador, 204); // sem meta: não audita de novo
        assertThat(auditorias("AGUA_META_ALTERADA")).hasSize(2);
        assertThat(auditorias("AGUA_META_REMOVIDA")).hasSize(1);
        // Resumo fixo: nunca o valor da meta.
        assertThat(String.join(" ", auditorias("AGUA_META_ALTERADA"))).doesNotContain("2500").doesNotContain("2600");
    }

    @Test
    void metaForaDaFaixaRecebe422NoCampoMetaMl() throws Exception {
        String rota = "/alunos/" + alunoId + "/agua/meta";
        for (Object invalido : new Object[] {99, 0, -1, 20_001}) {
            JsonNode erro = api.put(rota, treinador, Map.of("metaMl", invalido), 422);
            assertThat(erro.get("fieldErrors").get(0).get("field").asString()).isEqualTo("metaMl");
            // Só valores com 3+ dígitos: "0" é trecho legítimo do texto fixo ("100 ml a 20 L").
            if (String.valueOf(invalido).length() >= 3) {
                assertThat(erro.get("fieldErrors").get(0).get("message").asString()).doesNotContain(String.valueOf(invalido));
            }
        }
        api.put(rota, treinador, new LinkedHashMap<String, Object>(), 422); // corpo sem metaMl
        assertThat(contarMetasDoTreinador()).isZero();

        // As bordas valem (a dieta aceita até 20 L; o aluno continua com 500 a 10.000).
        assertThat(api.put(rota, treinador, Map.of("metaMl", 100), 200).get("metaMl").asInt()).isEqualTo(100);
        assertThat(api.put(rota, treinador, Map.of("metaMl", 20_000), 200).get("metaMl").asInt()).isEqualTo(20_000);
    }

    @Test
    void metaDoTreinadorOutraConsultoriaRecebe404ESemPermissaoRecebe403() throws Exception {
        String rota = "/alunos/" + alunoId + "/agua/meta";
        api.put(rota, treinador, Map.of("metaMl", 2500), 200);

        JsonNode outro = api.novoTreinador();
        api.get(rota, outro, 404);
        api.put(rota, outro, Map.of("metaMl", 1000), 404);
        api.delete(rota, outro, 404);
        assertThat(api.get(rota, treinador, 200).get("metaMl").asInt()).isEqualTo(2500); // a do B não mexeu na do A
        api.get(rota, null, 401);

        // O Assistente lê a dieta (DIETA_LER), mas não a altera (DIETA_ALTERAR).
        UUID usuario = UUID.fromString(treinador.path("usuario").path("id").asString());
        jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                + " and p.nome='Assistente'", usuario);
        try {
            assertThat(api.get(rota, treinador, 200).get("metaMl").asInt()).isEqualTo(2500);
            api.put(rota, treinador, Map.of("metaMl", 1000), 403);
            api.delete(rota, treinador, 403);
        } finally {
            jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                    + " and p.nome='Administrador'", usuario);
        }
        assertThat(api.get(rota, treinador, 200).get("metaMl").asInt()).isEqualTo(2500);
        // Rotas da meta são só da equipe: o aluno não escreve a do treinador.
        api.put(rota, aluno, Map.of("metaMl", 100), 403);
    }

    @Test
    void exportacaoLevaAMetaDoTreinadorEAnonimizarEExcluirContaApagam() throws Exception {
        api.put("/alunos/" + alunoId + "/agua/meta", treinador, Map.of("metaMl", 2500), 200);
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse();
        JsonNode dados = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(dados.get("preferenciaDeAgua").get("itens")).hasSize(1);
        assertThat(dados.get("preferenciaDeAgua").get("itens").get(0).get("metaDoTreinadorMl").asInt()).isEqualTo(2500);

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(contarMetasDoTreinador()).isZero();
    }

    @Test
    void excluirMinhaContaApagaAMetaDoTreinador() throws Exception {
        api.put("/alunos/" + alunoId + "/agua/meta", treinador, Map.of("metaMl", 2500), 200);
        api.post("/aluno/conta/excluir", aluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(contarMetasDoTreinador()).isZero();
    }

    private static Map<String, Object> marcacao(String id, Instant hora, int ml) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("hora", hora.toString());
        m.put("ml", ml);
        return m;
    }

    private static Map<String, Object> registroCom(UUID id, LocalDate data, Integer aguaMl, List<Map<String, Object>> marcacoes, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("data", data.toString());
        if (aguaMl != null) {
            r.put("aguaMl", aguaMl);
        }
        r.put("registros", marcacoes);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    private static Map<String, Object> recipiente(String id, String nome, int ml) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id);
        r.put("nome", nome);
        r.put("ml", ml);
        return r;
    }

    private static Map<String, Object> preferencia(List<Map<String, Object>> recipientes, Integer metaMl, Instant quando) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("recipientes", recipientes);
        p.put("metaMl", metaMl);
        p.put("alteradoNoAparelhoEm", quando.toString());
        return p;
    }

    private int contarMetasDoTreinador() {
        Integer n = jdbc.queryForObject("select count(*) from meta_de_agua_do_aluno where aluno_id = ?", Integer.class, alunoId);
        return n == null ? 0 : n;
    }

    private List<String> auditorias(String acao) {
        return jdbc.queryForList("select resumo from auditoria where acao = ? and entidade_id = ?", String.class, acao, alunoId);
    }

    private int contarPreferencias() {
        Integer n = jdbc.queryForObject("select count(*) from preferencia_de_agua where aluno_id = ?", Integer.class, alunoId);
        return n == null ? 0 : n;
    }

    private static Map<String, Object> registro(UUID id, LocalDate data, int aguaMl, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("data", data.toString());
        r.put("aguaMl", aguaMl);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    private JsonNode enviar(List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/agua", aluno, Map.of("registros", registros), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }

    private int contar() {
        Integer n = jdbc.queryForObject("select count(*) from agua_do_dia where aluno_id = ?", Integer.class, alunoId);
        return n == null ? 0 : n;
    }
}
