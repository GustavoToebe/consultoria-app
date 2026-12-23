package br.com.treinos.api.placas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Placas por exercício (V131, {@code docs/planos/placas-no-aluno.md}, D5 e D6): o aluno lê e grava a escolha e o peso (o mais
 * novo vence), o treinador lê com {@code REGISTRO_LER} e ajusta o peso com {@code ALUNO_ALTERAR} (auditado, sem o valor),
 * isolamento entre consultorias (404), anonimizado 409, e a seção da exportação. Só dados fictícios.
 */
@AutoConfigureMockMvc
class PlacasDoExercicioIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private UUID exercicioId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        exercicioId = api.criarExercicio(treinador, "Leg press fictício " + UUID.randomUUID());
        alunoId = api.criarAluno(treinador, "Aluno Placas Fictício");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    private static Map<String, Object> corpo(Boolean emPlacas, Object peso, Instant quando) {
        Map<String, Object> c = new LinkedHashMap<>();
        if (emPlacas != null) {
            c.put("emPlacas", emPlacas);
        }
        if (peso != null) {
            c.put("pesoDaPlacaKg", peso);
        }
        c.put("alteradoNoAparelhoEm", quando.toString());
        return c;
    }

    private String caminho() {
        return "/aluno/placas/" + exercicioId;
    }

    @Test
    void alunoCriaLeAtualizaEOMaisNovoVence() throws Exception {
        assertThat(api.get("/aluno/placas", aluno, 200)).isEmpty();
        Instant t0 = Instant.now().minus(1, ChronoUnit.HOURS);

        JsonNode criado = api.put(caminho(), aluno, corpo(true, null, t0), 200);
        assertThat(criado.get("emPlacas").asBoolean()).isTrue();
        assertThat(criado.get("pesoDaPlacaKg").isNull()).as("ninguém informou o peso").isTrue();

        JsonNode comPeso = api.put(caminho(), aluno, corpo(null, 7.5, t0.plusSeconds(60)), 200);
        assertThat(comPeso.get("emPlacas").asBoolean()).as("ausente mantém").isTrue();
        assertThat(comPeso.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("7.5");

        // Mudança mais antiga que a gravada: ignorada, devolve o gravado.
        JsonNode antigo = api.put(caminho(), aluno, corpo(false, 10, t0.plusSeconds(30)), 200);
        assertThat(antigo.get("emPlacas").asBoolean()).isTrue();
        assertThat(antigo.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("7.5");

        JsonNode lista = api.get("/aluno/placas", aluno, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("exercicioId").asString()).isEqualTo(exercicioId.toString());
        assertThat(lista.get(0).get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("7.5");
        assertThat(Instant.parse(lista.get(0).get("alteradoEm").asString())).isEqualTo(t0.plusSeconds(60).truncatedTo(ChronoUnit.MICROS));

        assertThat(api.put(caminho(), aluno, corpo(false, null, t0.plusSeconds(120)), 200).get("emPlacas").asBoolean()).isFalse();
        // Mesmo valor mais novo anda a data: o "sim" de outro aparelho, anterior a ele, não vence.
        api.put(caminho(), aluno, corpo(false, null, t0.plusSeconds(300)), 200);
        assertThat(api.put(caminho(), aluno, corpo(true, null, t0.plusSeconds(200)), 200).get("emPlacas").asBoolean()).isFalse();
    }

    @Test
    void ajusteDoTreinadorFicaDepoisDoRelogioAdiantadoDoAlunoEAMudancaAntigaDoAlunoNaoVence() throws Exception {
        Instant adiantado = Instant.now().plus(1, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MICROS);
        api.put(caminho(), aluno, corpo(true, 5, adiantado), 200);

        JsonNode ajustado = api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of("pesoDaPlacaKg", 7.5), 200);
        assertThat(Instant.parse(ajustado.get("alteradoEm").asString())).isAfter(adiantado);
        // O mesmo envio do aparelho adiantado chega de novo: não desfaz o ajuste do treinador.
        JsonNode reenvio = api.put(caminho(), aluno, corpo(true, 5, adiantado), 200);
        assertThat(reenvio.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("7.5");
    }

    @Test
    void pesoForaDaFaixaEDataNoFuturoDao422SemRepetirOValor() throws Exception {
        for (Object peso : List.<Object>of(0.4, 50.5, 5.255)) {
            JsonNode erro = api.put(caminho(), aluno, corpo(true, peso, Instant.now()), 422);
            assertThat(erro.get("fieldErrors").get(0).get("field").asString()).isEqualTo("pesoDaPlacaKg");
            // Só o texto do erro: o carimbo de hora da resposta pode conter os mesmos algarismos.
            assertThat(erro.get("message").asString() + erro.get("fieldErrors")).doesNotContain(peso.toString());
        }
        JsonNode futuro = api.put(caminho(), aluno, corpo(true, null, Instant.now().plus(3, ChronoUnit.DAYS)), 422);
        assertThat(futuro.get("fieldErrors").get(0).get("field").asString()).isEqualTo("alteradoNoAparelhoEm");
        assertThat(api.get("/aluno/placas", aluno, 200)).isEmpty();
    }

    @Test
    void exercicioDeOutraConsultoriaOuInexistenteE404EAlunoDeOutraConsultoriaE404NoTreinador() throws Exception {
        JsonNode outro = api.novoTreinador();
        UUID exercicioDoOutro = api.criarExercicio(outro, "Exercício do outro fictício");
        api.put("/aluno/placas/" + exercicioDoOutro, aluno, corpo(true, null, Instant.now()), 404);
        api.put("/aluno/placas/" + UUID.randomUUID(), aluno, corpo(true, null, Instant.now()), 404);
        api.put("/alunos/" + alunoId + "/placas/" + exercicioDoOutro, treinador, Map.of("pesoDaPlacaKg", 5), 404);

        api.get("/alunos/" + alunoId + "/placas", outro, 404);
        api.put("/alunos/" + alunoId + "/placas/" + exercicioDoOutro, outro, Map.of("pesoDaPlacaKg", 5), 404);
        assertThat(banco.queryForObject("select count(*) from placas_do_exercicio where aluno_id = ?", Integer.class, alunoId)).isZero();
    }

    @Test
    void treinadorLeEAjustaOPesoComAuditoriaSemOValorEMembroSemAlunoAlterarRecebe403() throws Exception {
        api.put(caminho(), aluno, corpo(true, null, Instant.now().minusSeconds(60)), 200);

        JsonNode ajustado = api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of("pesoDaPlacaKg", 12.5), 200);
        assertThat(ajustado.get("emPlacas").asBoolean()).as("o treinador só mexe no peso").isTrue();
        assertThat(ajustado.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("12.5");
        // Mesmo peso de novo não audita.
        api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of("pesoDaPlacaKg", 12.50), 200);
        api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of("pesoDaPlacaKg", 0.4), 422);
        api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of(), 422);

        JsonNode lista = api.get("/alunos/" + alunoId + "/placas", treinador, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("12.5");
        assertThat(api.get("/aluno/placas", aluno, 200).get(0).get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("12.5");

        List<Map<String, Object>> eventos = banco.queryForList(
                "select entidade_id, resumo from auditoria where acao = 'PESO_DA_PLACA_ALTERADO' and entidade_id = ?", alunoId);
        assertThat(eventos).hasSize(1);
        assertThat(eventos.get(0).get("resumo").toString()).doesNotContain("12").doesNotContain("Aluno Placas")
                .isEqualTo("Ajustou o peso da placa de um exercício do aluno.");

        JsonNode leitor = membro(Set.of("REGISTRO_LER"));
        assertThat(api.get("/alunos/" + alunoId + "/placas", leitor, 200)).hasSize(1);
        api.put("/alunos/" + alunoId + "/placas/" + exercicioId, leitor, Map.of("pesoDaPlacaKg", 5), 403);
    }

    @Test
    void exportacaoTrazASecaoEAlunoAnonimizadoE409SemSobrarLinha() throws Exception {
        api.put(caminho(), aluno, corpo(true, new BigDecimal("2.5"), Instant.now()), 200);
        JsonNode secao = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).get("placasDosExercicios");
        assertThat(secao.get("truncado").asBoolean()).isFalse();
        assertThat(secao.get("itens")).hasSize(1);
        assertThat(secao.get("itens").get(0).get("exercicioId").asString()).isEqualTo(exercicioId.toString());
        assertThat(secao.get("itens").get(0).get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("2.5");

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Placas Fictício"), 200);
        assertThat(banco.queryForObject("select count(*) from placas_do_exercicio where aluno_id = ?", Integer.class, alunoId)).isZero();
        JsonNode erro = api.put("/alunos/" + alunoId + "/placas/" + exercicioId, treinador, Map.of("pesoDaPlacaKg", 5), 409);
        assertThat(erro.get("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
