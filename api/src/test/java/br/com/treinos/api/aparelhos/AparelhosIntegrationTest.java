package br.com.treinos.api.aparelhos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Memória de aparelhos sincronizada (V270, E1 1C): reenvio não duplica, edição sobre versão antiga vira conflito, a última
 * montagem segue a ordem da execução, cada aluno só vê os seus e a anonimização apaga. Dados fictícios.
 */
@AutoConfigureMockMvc
class AparelhosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Aparelhos");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    @Test
    void reenvioNaoDuplicaEEdicaoSobreVersaoAntigaViraConflitoComACopiaDoServidor() throws Exception {
        JsonNode primeiro = enviar(aluno, edicao("a1", 0, "Inclinado A", 4));
        assertThat(primeiro.get("situacao").asString()).isEqualTo("ACEITO");
        assertThat(primeiro.get("aparelho").get("versao").asInt()).isEqualTo(1);
        // A mesma fila enviada duas vezes (resposta perdida) não duplica nem sobe a versão.
        assertThat(enviar(aluno, edicao("a1", 0, "Inclinado A", 4)).get("aparelho").get("versao").asInt()).isEqualTo(1);
        assertThat(enviar(aluno, edicao("a1", 1, "Inclinado A", 5)).get("aparelho").get("versao").asInt()).isEqualTo(2);

        // Outro celular editou a partir da versão 1: conflito, e nada é gravado.
        JsonNode atrasado = enviar(aluno, edicao("a1", 1, "Janela", 4));
        assertThat(atrasado.get("situacao").asString()).isEqualTo("CONFLITO");
        assertThat(atrasado.get("aparelho").get("apelido").asString()).isEqualTo("Inclinado A");
        assertThat(atrasado.get("aparelho").get("ajustes").get(0).get("posicao").asInt()).isEqualTo(5);
        assertThat(enviar(aluno, edicao("a1", 2, "Janela", 4)).get("aparelho").get("versao").asInt()).isEqualTo(3);

        assertThat(enviar(aluno, edicao("a2", 0, " ", 4)).get("situacao").asString()).isEqualTo("RECUSADO");
        assertThat(api.get("/aluno/aparelhos", aluno, 200).size()).isEqualTo(1);
    }

    @Test
    void cadaAlunoSoVeOsSeusEATreinadoraNaoUsaARota() throws Exception {
        enviar(aluno, edicao("a1", 0, "Inclinado A", 4));
        UUID outroId = api.criarAluno(treinador, "Outro Aluno Fictício");
        JsonNode outro = api.convidarEEntrar(treinador, outroId);
        assertThat(api.get("/aluno/aparelhos", outro, 200).size()).isZero();
        // O mesmo id em outro aluno é outro aparelho.
        assertThat(enviar(outro, edicao("a1", 0, "Do outro", 1)).get("aparelho").get("versao").asInt()).isEqualTo(1);
        assertThat(api.get("/aluno/aparelhos", aluno, 200).get(0).get("apelido").asString()).isEqualTo("Inclinado A");
        api.get("/aluno/aparelhos", treinador, 403);
    }

    @Test
    void outraConsultoriaNaoVeNemAlteraOsAparelhos() throws Exception {
        enviar(aluno, edicao("a1", 0, "Inclinado A", 4));
        JsonNode outroTreinador = api.novoTreinador();
        JsonNode deLa = api.convidarEEntrar(outroTreinador, api.criarAluno(outroTreinador, "Aluno Fictício de Outra Consultoria"));
        assertThat(api.get("/aluno/aparelhos", deLa, 200).size()).isZero();
        // O mesmo id e a mesma versão base, vindos de outra consultoria, criam o aparelho de lá; o daqui não muda.
        assertThat(enviar(deLa, edicao("a1", 1, "De lá", 1)).get("aparelho").get("versao").asInt()).isEqualTo(1);
        assertThat(api.get("/aluno/aparelhos", aluno, 200).get(0).get("apelido").asString()).isEqualTo("Inclinado A");
        assertThat(jdbc.queryForObject("select count(distinct consultoria_id) from aparelho_do_aluno where id = 'a1' and consultoria_id in"
                + " (select consultoria_id from aluno where id = ?) ", Integer.class, alunoId)).isEqualTo(1);
        api.get("/alunos/" + alunoId + "/exportacao", outroTreinador, 404);
        api.post("/alunos/" + alunoId + "/anonimizar", outroTreinador, Map.of("nomeConfirmado", "Aluno Fictício Aparelhos"), 404);
        assertThat(jdbc.queryForObject("select count(*) from aparelho_do_aluno where aluno_id = ?", Integer.class, alunoId)).isEqualTo(1);
    }

    @Test
    void ultimaMontagemSegueAOrdemDaExecucaoEAAnonimizacaoApaga() throws Exception {
        var treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        String versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        enviar(aluno, edicao("a1", 0, "Inclinado A", 4));
        api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(registro(versaoId, treino, hoje, 4, Instant.now()))), 200);
        // Chega depois, mas é de um treino anterior (e com o nome antigo do aparelho): não toma o lugar da de hoje.
        api.post("/aluno/execucoes/lote", aluno, Map.of("registros",
                List.of(registro(versaoId, treino, hoje.minusDays(3), 7, Instant.now().plusSeconds(60)))), 200);

        JsonNode ultimas = api.get("/aluno/aparelhos", aluno, 200).get(0).get("ultimas");
        assertThat(ultimas.size()).isEqualTo(1);
        JsonNode ultima = ultimas.values().iterator().next();
        assertThat(ultima.get("data").asString()).isEqualTo(hoje.toString());
        assertThat(ultima.get("montagem").get("ajustes").get(0).get("posicao").asInt()).isEqualTo(4);

        assertThat(api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).get("aparelhos").toString()).contains("Inclinado A");
        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício Aparelhos"), 200);
        assertThat(jdbc.queryForObject("select count(*) from aparelho_do_aluno where aluno_id = ?", Integer.class, alunoId)).isZero();
    }

    @Test
    void pesosDaMaquinaSaoGuardadosOAppAnteriorNaoOsApagaESaemNaExportacao() throws Exception {
        List<Map<String, Object>> placas = List.of(Map.of("kg", 4.5, "escrito", 10), Map.of("kg", 11, "escrito", 25));
        Map<String, Object> comPesos = new LinkedHashMap<>(edicao("a1", 0, "Remada baixa", 4));
        comPesos.put("pesos", Map.of("unidade", "lb", "placas", placas));
        assertThat(enviar(aluno, comPesos).get("aparelho").get("pesos").get("placas").size()).isEqualTo(2);
        // Reenvio do mesmo (com 4.50 no lugar de 4.5) não sobe a versão.
        assertThat(enviar(aluno, comPesos).get("aparelho").get("versao").asInt()).isEqualTo(1);
        // O app anterior não conhece o campo: edita o cadastro sem ele, e os pesos ficam.
        JsonNode doAntigo = enviar(aluno, edicao("a1", 1, "Remada", 5));
        assertThat(doAntigo.get("situacao").asString()).isEqualTo("ACEITO");
        assertThat(doAntigo.get("aparelho").get("pesos").get("placas").get(1).get("kg").asDouble()).isEqualTo(11.0);
        // Sobre uma versão antiga e sem mudar mais nada, também não vira conflito.
        assertThat(enviar(aluno, edicao("a1", 1, "Remada", 5)).get("situacao").asString()).isEqualTo("ACEITO");

        for (Object invalidos : List.of(
                Map.of("unidade", "st", "placas", placas),
                Map.of("unidade", "kg", "placas", List.of()),
                Map.of("unidade", "kg", "placas", List.of(Map.of("kg", 10, "escrito", 10), Map.of("kg", 10, "escrito", 20))),
                Map.of("unidade", "kg", "placas", List.of(Map.of("kg", 1001, "escrito", 1001))),
                Map.of("unidade", "kg", "placas", List.of(Map.of("kg", 5.005, "escrito", 5))))) {
            Map<String, Object> ruim = new LinkedHashMap<>(edicao("a1", 2, "Remada", 5));
            ruim.put("pesos", invalidos);
            assertThat(enviar(aluno, ruim).get("situacao").asString()).isEqualTo("RECUSADO");
        }
        assertThat(api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).get("aparelhos").toString()).contains("\"escrito\":25");
    }

    @Test
    void maquinaQueNaoDivideOPesoFicaGuardadaEOAppAnteriorNaoAApaga() throws Exception {
        Map<String, Object> marcada = new LinkedHashMap<>(edicao("a1", 0, "Remada baixa", 4));
        marcada.put("semDivisao", true);
        assertThat(enviar(aluno, marcada).get("aparelho").get("semDivisao").asBoolean()).isTrue();
        assertThat(enviar(aluno, edicao("a1", 1, "Remada", 5)).get("aparelho").get("semDivisao").asBoolean()).isTrue();
        assertThat(api.get("/aluno/aparelhos", aluno, 200).get(0).get("semDivisao").asBoolean()).isTrue();
        // Voltar atrás vai como falso, não como ausente.
        Map<String, Object> desfeita = new LinkedHashMap<>(edicao("a1", 2, "Remada", 5));
        desfeita.put("semDivisao", false);
        assertThat(enviar(aluno, desfeita).get("aparelho").get("semDivisao").asBoolean()).isFalse();
    }

    private static Map<String, Object> edicao(String id, int versaoBase, String apelido, int banco) {
        return Map.of("id", id, "versaoBase", versaoBase, "apelido", apelido,
                "ajustes", List.of(Map.of("nome", "Banco", "posicao", banco, "limite", 8)), "perfis", List.of(), "arquivado", false);
    }

    private JsonNode enviar(JsonNode login, Map<String, Object> edicao) throws Exception {
        return api.post("/aluno/aparelhos", login, Map.of("aparelhos", List.of(edicao)), 200).get("resultados").get(0);
    }

    private static Map<String, Object> registro(String versaoId, ApiDeTeste.TreinoDeTeste treino, LocalDate data, int banco, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("serieUid", treino.wsUid().toString());
        r.put("data", data.toString());
        r.put("repeticoes", 6);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", quando.toString());
        r.put("montagem", Map.of("aparelhoId", "a1", "apelido", "Inclinado A",
                "ajustes", List.of(Map.of("nome", "Banco", "posicao", banco, "limite", 8)), "esquerdo", List.of(), "direito", List.of()));
        return r;
    }
}
