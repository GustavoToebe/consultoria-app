package br.com.treinos.api.execucao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.treino.ConteudoTreino.Tecnica;
import br.com.treinos.api.web.Fuso;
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
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Registro em placas na sincronização (V131, {@code docs/planos/placas-no-aluno.md}, D1 a D4 e D7): a carga continua em
 * kg e vale {@code placas × peso}; a série guarda as placas e o peso daquele registro. Dados fictícios.
 */
@AutoConfigureMockMvc
class PlacasNaExecucaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;
    private String versaoId;
    private final UUID sessao = UUID.randomUUID();
    private final UUID exercicio = UUID.randomUUID();
    private final UUID exercicioId = UUID.randomUUID();
    private final UUID ws = UUID.randomUUID();
    private final UUID cluster = UUID.randomUUID();
    private final UUID livre = UUID.randomUUID();
    private final UUID livreWs = UUID.randomUUID();
    private final UUID semCarga = UUID.randomUUID();
    private final UUID semCargaWs = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Placas");
        ExercicioPlano maquina = new ExercicioPlano(exercicio, exercicioId, "Cadeira fictícia", "MAQUINA", null, null, true,
                "kg", List.of(Serie.de(ws, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO")),
                Serie.de(cluster, "WORKING", 6, 6, Carga.de("CARGA_TRABALHO")).comTecnica(Tecnica.cluster(List.of(3, 3), 15, null))));
        ExercicioPlano semBiblioteca = new ExercicioPlano(livre, null, "Exercício livre fictício", "LIVRE", null, null, true,
                "kg", List.of(Serie.de(livreWs, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO"))));
        ExercicioPlano semKg = new ExercicioPlano(semCarga, UUID.randomUUID(), "Prancha fictícia", "PESO_CORPORAL", null, null,
                true, "nenhuma", List.of(Serie.de(semCargaWs, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO"))));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(null, null, List.of(new Sessao(sessao, "Segunda - Pernas", 1,
                "TREINO", null, null, null, List.of(maquina, semBiblioteca, semKg)))));
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void seisPlacasDeCincoKgViramTrintaKgEVoltamNoHistoricoENoPainel() throws Exception {
        UUID id = UUID.randomUUID();
        assertThat(situacoes(enviar(emPlacas(registro(id, ws, "30", Instant.now()), 6, "5")))).containsExactly("ACEITO");

        Map<String, Object> linha = jdbc.queryForMap("select carga, placas, peso_da_placa_kg from execucao_serie where id = ?", id);
        assertThat((BigDecimal) linha.get("carga")).isEqualByComparingTo("30");
        assertThat(((Number) linha.get("placas")).intValue()).isEqualTo(6);
        assertThat((BigDecimal) linha.get("peso_da_placa_kg")).isEqualByComparingTo("5");

        JsonNode serie = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0);
        assertThat(serie.get("placas").asInt()).isEqualTo(6);
        assertThat(serie.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("5");
        assertThat(serie.get("carga").decimalValue()).isEqualByComparingTo("30");

        JsonNode ultima = api.get("/aluno/painel", aluno, 200).get("ultimasCargas").get(exercicioId.toString());
        assertThat(ultima.get("placas").asInt()).isEqualTo(6);
        assertThat(ultima.get("pesoDaPlacaKg").decimalValue()).isEqualByComparingTo("5");
    }

    @Test
    void reenvioMaisNovoTrocaKgPorPlacasEVoltaAKgSemValorVelhoEIdempotente() throws Exception {
        UUID id = UUID.randomUUID();
        Instant quando = Instant.now();
        assertThat(situacoes(enviar(registro(id, ws, "40", quando)))).containsExactly("ACEITO");
        assertPlacas(id, null, null);

        Map<String, Object> placas = emPlacas(registro(id, ws, "37.5", quando.plusSeconds(60)), 3, "12.5");
        assertThat(situacoes(enviar(placas))).containsExactly("ACEITO");
        assertPlacas(id, 3, "12.5");
        // Reenviar o mesmo registro não duplica nem regrava.
        assertThat(situacoes(enviar(placas))).containsExactly("IGNORADO_ANTIGO");

        assertThat(situacoes(enviar(registro(id, ws, "42", quando.plusSeconds(120))))).containsExactly("ACEITO");
        assertPlacas(id, null, null);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);
    }

    @Test
    void registrosForaDaRegraSaoRecusadosComMotivoFixoSemDerrubarOLote() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> soPlacas = registro(UUID.randomUUID(), ws, "30", agora);
        soPlacas.put("placas", 6);
        Map<String, Object> soPeso = registro(UUID.randomUUID(), ws, "30", agora);
        soPeso.put("pesoDaPlacaKg", "5");
        Map<String, Object> placas51 = emPlacas(registro(UUID.randomUUID(), ws, "51", agora), 51, "1");
        Map<String, Object> zeroPlacas = emPlacas(registro(UUID.randomUUID(), ws, "0", agora), 0, "5");
        Map<String, Object> pesoPequeno = emPlacas(registro(UUID.randomUUID(), ws, "2", agora), 5, "0.4");
        Map<String, Object> acimaDoTeto = emPlacas(registro(UUID.randomUUID(), ws, "2000", agora), 50, "41");
        Map<String, Object> naoConfere = emPlacas(registro(UUID.randomUUID(), ws, "31", agora), 6, "5");
        Map<String, Object> semCarga = emPlacas(registro(UUID.randomUUID(), ws, null, agora), 6, "5");
        Map<String, Object> comEtapas = emPlacas(registro(UUID.randomUUID(), cluster, "30", agora), 6, "5");
        comEtapas.put("etapas", List.of(etapa(1), etapa(2)));
        Map<String, Object> exercicioLivre = emPlacas(registro(UUID.randomUUID(), livreWs, "30", agora), 6, "5");
        exercicioLivre.put("exercicioUid", livre.toString());
        Map<String, Object> valido = emPlacas(registro(UUID.randomUUID(), ws, "30", agora), 6, "5");

        JsonNode resposta = enviar(soPlacas, soPeso, placas51, zeroPlacas, pesoPequeno, acimaDoTeto, naoConfere, semCarga,
                comEtapas, exercicioLivre, valido);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO",
                "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "ACEITO");
        List<String> motivos = resposta.get("resultados").valueStream().limit(10).map(r -> r.get("motivo").asString()).toList();
        assertThat(motivos.get(0)).isEqualTo("Placas e peso da placa vão sempre juntos.");
        assertThat(motivos.get(1)).isEqualTo("Placas e peso da placa vão sempre juntos.");
        assertThat(motivos.get(2)).doesNotContain("51");
        assertThat(motivos.get(4)).doesNotContain("0,4").doesNotContain("0.4");
        assertThat(motivos.get(5)).doesNotContain("41");
        assertThat(motivos.get(6)).isEqualTo("A carga não confere com as placas.").doesNotContain("31");
        assertThat(motivos.get(7)).isEqualTo("A carga não confere com as placas.");
        assertThat(motivos.get(8)).isEqualTo("Série com etapas não é registrada em placas.");
        assertThat(motivos.get(9)).isEqualTo("Exercício livre não é registrado em placas.");
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);

        // Controle: os mesmos registros sem placas passam (só as placas os recusavam).
        Map<String, Object> etapasEmKg = registro(UUID.randomUUID(), cluster, "30", agora);
        etapasEmKg.put("etapas", List.of(etapa(1), etapa(2)));
        Map<String, Object> livreEmKg = registro(UUID.randomUUID(), livreWs, "30", agora);
        livreEmKg.put("exercicioUid", livre.toString());
        assertThat(situacoes(enviar(etapasEmKg, livreEmKg))).containsExactly("ACEITO", "ACEITO");
    }

    @Test
    void serieSemCargaEmKgNaoERegistradaEmPlacas() throws Exception {
        Map<String, Object> emPlacas = emPlacas(registro(UUID.randomUUID(), semCargaWs, "30", Instant.now()), 6, "5");
        emPlacas.put("exercicioUid", semCarga.toString());
        Map<String, Object> semPlacas = registro(UUID.randomUUID(), semCargaWs, null, Instant.now());
        semPlacas.put("exercicioUid", semCarga.toString());

        JsonNode resposta = enviar(emPlacas, semPlacas);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "ACEITO");
        assertThat(resposta.get("resultados").get(0).get("motivo").asString()).isEqualTo("Esta série não é registrada em placas.");
    }

    // ---- Apoio ----

    private void assertPlacas(UUID id, Integer placas, String peso) {
        Map<String, Object> linha = jdbc.queryForMap("select placas, peso_da_placa_kg from execucao_serie where id = ?", id);
        if (placas == null) {
            assertThat(linha.get("placas")).isNull();
            assertThat(linha.get("peso_da_placa_kg")).isNull();
        } else {
            assertThat(((Number) linha.get("placas")).intValue()).isEqualTo(placas);
            assertThat((BigDecimal) linha.get("peso_da_placa_kg")).isEqualByComparingTo(peso);
        }
    }

    private static Map<String, Object> emPlacas(Map<String, Object> r, int placas, String peso) {
        r.put("placas", placas);
        r.put("pesoDaPlacaKg", peso);
        return r;
    }

    private static Map<String, Object> etapa(int posicao) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("posicao", posicao);
        e.put("repeticoes", 3);
        e.put("carga", "30");
        e.put("situacao", "FEITA");
        return e;
    }

    private Map<String, Object> registro(UUID id, UUID serieUid, String carga, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", sessao.toString());
        r.put("exercicioUid", exercicio.toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", hoje.toString());
        r.put("carga", carga);
        r.put("repeticoes", 6);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    @SafeVarargs
    private JsonNode enviar(Map<String, Object>... registros) throws Exception {
        return api.post("/aluno/execucoes/lote", aluno, Map.of("registros", new ArrayList<>(List.of(registros))), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }
}
