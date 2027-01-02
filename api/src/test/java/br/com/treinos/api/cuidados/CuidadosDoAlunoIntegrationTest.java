package br.com.treinos.api.cuidados;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O que o aluno informa, a revisão da equipe, as orientações e o aviso de exercício. Só dados fictícios. */
@AutoConfigureMockMvc
class CuidadosDoAlunoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Cuidados");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    private JsonNode informar(UUID pedido) throws Exception {
        return api.post("/aluno/cuidados", aluno, Map.of("tipo", "LESAO", "regiao", "JOELHO", "lado", "DIREITO", "pedidoId", pedido), 200);
    }

    private Map<String, Object> dor(UUID pedido, int intensidade) {
        return Map.of("pedidoId", pedido, "regiao", "OMBRO", "lado", "ESQUERDO", "intensidade", intensidade, "data",
                LocalDate.now(ZoneId.of("America/Sao_Paulo")).toString());
    }

    private JsonNode daEquipe() throws Exception {
        return api.get("/alunos/" + alunoId + "/cuidados", treinador, 200);
    }

    @Test
    void alunoInformaSemAnotacaoENaoEditaDepoisDeConfirmado() throws Exception {
        UUID pedido = UUID.randomUUID();
        JsonNode criado = informar(pedido);
        assertThat(informar(pedido).path("id").asString()).isEqualTo(criado.path("id").asString());
        assertThat(criado.path("situacao").asString()).isEqualTo("INFORMADO");
        assertThat(criado.has("anotacaoInterna")).isFalse();
        assertThat(criado.has("nivel")).isFalse();
        String id = criado.path("id").asString();
        assertThat(api.get("/cuidados/para-revisar", treinador, 200).get(0).path("motivo").asString()).isEqualTo("FALTA_CONFIRMAR");

        api.post("/alunos/" + alunoId + "/cuidados/" + id + "/confirmar", treinador, Map.of("versao", criado.path("versao").asLong()), 200);
        // Reenvio depois de confirmado: devolve o mesmo, a fila do aparelho não trava.
        assertThat(informar(pedido).path("situacao").asString()).isEqualTo("CONFIRMADO");
        api.put("/aluno/cuidados/" + id, aluno, Map.of("tipo", "LESAO", "regiao", "JOELHO", "versao", 1), 409);
        api.post("/aluno/cuidados/" + id + "/correcao", aluno, Map.of("texto", "É o esquerdo"), 204);
        assertThat(daEquipe().get(0).path("correcaoPedida").asString()).isEqualTo("É o esquerdo");
        assertThat(api.get("/cuidados/para-revisar", treinador, 200).get(0).path("motivo").asString()).isEqualTo("CORRECAO_PEDIDA");
        // Salvar sem mudar é manter: o pedido sai da lista.
        api.put("/alunos/" + alunoId + "/cuidados/" + id, treinador, Map.of("tipo", "LESAO", "regiao", "JOELHO", "lado", "DIREITO",
                "versao", daEquipe().get(0).path("versao").asLong()), 200);
        assertThat(api.get("/cuidados/para-revisar", treinador, 200)).isEmpty();
    }

    @Test
    void descartarPedeMotivoQueNaoChegaAoAluno() throws Exception {
        JsonNode criado = informar(UUID.randomUUID());
        String rota = "/alunos/" + alunoId + "/cuidados/" + criado.path("id").asString() + "/descartar";
        api.post(rota, treinador, Map.of("versao", criado.path("versao").asLong()), 422);
        api.post(rota, treinador, Map.of("versao", criado.path("versao").asLong(), "motivo", "Motivo interno fictício"), 204);
        assertThat(daEquipe()).isEmpty();
        JsonNode meus = api.get("/aluno/cuidados", aluno, 200);
        assertThat(meus.get(0).path("situacao").asString()).isEqualTo("DESCARTADO");
        assertThat(meus.toString()).doesNotContain("Motivo interno");
    }

    @Test
    void dorSomaNoMesmoItemENaoDuplicaNoReenvio() throws Exception {
        UUID pedido = UUID.randomUUID();
        api.post("/aluno/cuidados/dor", aluno, dor(pedido, 4), 204);
        api.post("/aluno/cuidados/dor", aluno, dor(pedido, 4), 204);
        api.post("/aluno/cuidados/dor", aluno, dor(UUID.randomUUID(), 6), 204);
        JsonNode lista = daEquipe();
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).path("origem").asString()).isEqualTo("TREINO");
        assertThat(lista.get(0).path("relatos")).hasSize(2);
    }

    @Test
    void outraConsultoriaNaoVeNemRevisaEOAlunoSoVeOSeu() throws Exception {
        JsonNode criado = informar(UUID.randomUUID());
        JsonNode outro = api.novoTreinador();
        api.post("/alunos/" + alunoId + "/cuidados/" + criado.path("id").asString() + "/confirmar", outro, Map.of("versao", 0), 404);
        api.get("/alunos/" + alunoId + "/cuidados/exercicios", outro, 404);
        assertThat(api.get("/cuidados/para-revisar", outro, 200)).isEmpty();
        UUID segundo = api.criarAluno(treinador, "Segundo Aluno Fictício");
        JsonNode outroAluno = api.convidarEEntrar(treinador, segundo);
        assertThat(api.get("/aluno/cuidados", outroAluno, 200)).isEmpty();
        api.put("/aluno/cuidados/" + criado.path("id").asString(), outroAluno, Map.of("tipo", "LESAO", "regiao", "JOELHO", "versao", 0), 404);
    }

    @Test
    void orientacaoNasceVaziaEExercicioAvisaSoDepoisDeConfirmado() throws Exception {
        assertThat(api.get("/planejamento/orientacoes", treinador, 200)).isEmpty();
        api.put("/planejamento/orientacoes", treinador,
                Map.of("alvoTipo", "REGIAO", "alvoCodigo", "JOELHO", "nivelPadrao", "NAO_USAR", "evitarMarcas", List.of("IMPACTO")), 200);
        assertThat(api.get("/planejamento/orientacoes", api.novoTreinador(), 200)).isEmpty();
        UUID agachamento = UUID.fromString(api.post("/exercicios", treinador,
                Map.of("nome", "Agachamento livre com barra", "modalidade", "LIVRE"), 200).path("id").asString());
        UUID proprio = UUID.fromString(api.post("/exercicios", treinador,
                Map.of("nome", "Exercício próprio fictício", "modalidade", "LIVRE"), 200).path("id").asString());
        JsonNode criado = informar(UUID.randomUUID());
        String rota = "/alunos/" + alunoId + "/cuidados/exercicios";
        assertThat(api.get(rota, treinador, 200).path("exercicios")).isEmpty();
        api.post("/alunos/" + alunoId + "/cuidados/" + criado.path("id").asString() + "/confirmar", treinador,
                Map.of("versao", criado.path("versao").asLong()), 200);
        JsonNode alertas = api.get(rota, treinador, 200);
        assertThat(alertas.path("cuidados").get(0).path("nivel").asString()).isEqualTo("NAO_USAR");
        assertThat(alertas.path("exercicios")).anySatisfy(e -> {
            assertThat(e.path("exercicioId").asString()).isEqualTo(agachamento.toString());
            assertThat(e.path("naoUsar").asBoolean()).isTrue();
        });
        assertThat(alertas.path("semRegioes").toString()).contains(proprio.toString());
    }
}
