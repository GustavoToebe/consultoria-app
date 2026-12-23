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
 * Carga extra na sincronização (V168, {@code docs/planos/registro-e-acompanhamento-21-12.md}, passo 1): a carga continua em
 * kg e vale {@code base + adicional}; a série guarda os componentes como o aluno os digitou. Dados fictícios.
 */
@AutoConfigureMockMvc
class CargaExtraNaExecucaoIntegrationTest extends AbstractIntegrationTest {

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
    private final UUID restPause = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Carga Extra");
        ExercicioPlano barra = new ExercicioPlano(exercicio, exercicioId, "Agachamento fictício", "LIVRE", null, null, true,
                "kg", List.of(Serie.de(ws, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO")),
                Serie.de(cluster, "WORKING", 6, 6, Carga.de("CARGA_TRABALHO")).comTecnica(Tecnica.cluster(List.of(3, 3), 15, null)),
                Serie.de(restPause, "WORKING", 6, 8, Carga.de("CARGA_TRABALHO")).comTecnica(Tecnica.restPause(15, null, 1))));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(null, null, List.of(new Sessao(sessao, "Segunda - Pernas", 1,
                "TREINO", null, null, null, List.of(barra)))));
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void libraMaisKgGravaASomaEOsComponentesEVoltamNoHistoricoENoPainel() throws Exception {
        UUID id = UUID.randomUUID();
        assertThat(situacoes(enviar(comExtra(registro(id, ws, "106.83", Instant.now()), "230", "lb", "2.5", "kg"))))
                .containsExactly("ACEITO");

        Map<String, Object> linha = jdbc.queryForMap("select carga, carga_base_valor, carga_base_unidade, carga_adicional_valor,"
                + " carga_adicional_unidade from execucao_serie where id = ?", id);
        assertThat((BigDecimal) linha.get("carga")).isEqualByComparingTo("106.83");
        assertThat((BigDecimal) linha.get("carga_base_valor")).isEqualByComparingTo("230");
        assertThat(linha.get("carga_base_unidade")).isEqualTo("lb");
        assertThat((BigDecimal) linha.get("carga_adicional_valor")).isEqualByComparingTo("2.5");
        assertThat(linha.get("carga_adicional_unidade")).isEqualTo("kg");

        JsonNode serie = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0);
        assertThat(serie.get("cargaExtra").get("base").get("unidade").asString()).isEqualTo("lb");
        assertThat(serie.get("cargaExtra").get("adicional").get("valor").decimalValue()).isEqualByComparingTo("2.5");

        JsonNode ultima = api.get("/aluno/painel", aluno, 200).get("ultimasCargas").get(exercicioId.toString());
        assertThat(ultima.get("cargaExtra").get("base").get("valor").decimalValue()).isEqualByComparingTo("230");
        assertThat(ultima.get("carga").decimalValue()).isEqualByComparingTo("106.83");
    }

    @Test
    void reenvioMaisNovoEditaERemoverOExtraZeraAsColunasEReenvioIgualNaoDuplica() throws Exception {
        UUID id = UUID.randomUUID();
        Instant quando = Instant.now();
        Map<String, Object> com = comExtra(registro(id, ws, "101.25", quando), "100", "kg", "1.25", "kg");
        assertThat(situacoes(enviar(com))).containsExactly("ACEITO");
        assertExtra(id, "100", "kg", "1.25", "kg");
        // Reenviar o mesmo lote duas vezes conserva uma única execução.
        assertThat(situacoes(enviar(com))).containsExactly("IGNORADO_ANTIGO");

        assertThat(situacoes(enviar(comExtra(registro(id, ws, "102.5", quando.plusSeconds(60)), "100", "kg", "2.5", "kg"))))
                .containsExactly("ACEITO");
        assertExtra(id, "100", "kg", "2.5", "kg");

        assertThat(situacoes(enviar(registro(id, ws, "100", quando.plusSeconds(120))))).containsExactly("ACEITO");
        assertExtra(id, null, null, null, null);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);
    }

    @Test
    void registrosForaDaRegraSaoRecusadosComMotivoFixoSemDerrubarOLote() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> naoConfere = comExtra(registro(UUID.randomUUID(), ws, "107", agora), "230", "lb", "2.5", "kg");
        Map<String, Object> semCarga = comExtra(registro(UUID.randomUUID(), ws, null, agora), "100", "kg", "1.25", "kg");
        Map<String, Object> unidadeEstranha = comExtra(registro(UUID.randomUUID(), ws, "102.5", agora), "100", "oz", "2.5", "kg");
        Map<String, Object> casasDemais = comExtra(registro(UUID.randomUUID(), ws, "100", agora), "100.005", "kg", "2.5", "kg");
        Map<String, Object> adicionalZero = comExtra(registro(UUID.randomUUID(), ws, "100", agora), "100", "kg", "0", "kg");
        Map<String, Object> acimaDoTeto = comExtra(registro(UUID.randomUUID(), ws, "2000", agora), "1999.5", "kg", "1", "kg");
        Map<String, Object> comPlacas = comExtra(registro(UUID.randomUUID(), ws, "101.25", agora), "100", "kg", "1.25", "kg");
        comPlacas.put("placas", 5);
        comPlacas.put("pesoDaPlacaKg", "20.25");
        Map<String, Object> comEtapas = comExtra(registro(UUID.randomUUID(), cluster, "101.25", agora), "100", "kg", "1.25", "kg");
        comEtapas.put("etapas", List.of(etapa(1), etapa(2)));
        // Rest-pause também não aceita (decisão do Gustavo de 21/12: Cluster e Rest-pause sem carga extra).
        Map<String, Object> noRestPause = comExtra(registro(UUID.randomUUID(), restPause, "101.25", agora), "100", "kg", "1.25", "kg");
        noRestPause.put("etapas", List.of(etapa(1), etapa(2)));
        Map<String, Object> valido = comExtra(registro(UUID.randomUUID(), ws, "101.25", agora), "100", "kg", "1.25", "kg");

        JsonNode resposta = enviar(naoConfere, semCarga, unidadeEstranha, casasDemais, adicionalZero, acimaDoTeto, comPlacas,
                comEtapas, noRestPause, valido);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO",
                "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "ACEITO");
        List<String> motivos = resposta.get("resultados").valueStream().limit(9).map(r -> r.get("motivo").asString()).toList();
        assertThat(motivos.get(0)).isEqualTo("A carga não confere com a base e o adicional.").doesNotContain("107");
        assertThat(motivos.get(1)).isEqualTo("A carga não confere com a base e o adicional.");
        assertThat(motivos.get(2)).startsWith("Carga extra inválida").doesNotContain("oz");
        assertThat(motivos.get(3)).startsWith("Carga extra inválida").doesNotContain("100.005");
        assertThat(motivos.get(5)).startsWith("Carga extra inválida");
        assertThat(motivos.get(6)).isEqualTo("Carga extra não se combina com registro em placas.");
        assertThat(motivos.get(7)).isEqualTo("Série com etapas não aceita carga extra.");
        assertThat(motivos.get(8)).isEqualTo("Série com etapas não aceita carga extra.");
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);

        // Controle: o mesmo registro de etapas sem a composição passa (só a carga extra o recusava).
        Map<String, Object> etapasSemExtra = registro(UUID.randomUUID(), cluster, "30", agora);
        etapasSemExtra.put("etapas", List.of(etapa(1), etapa(2)));
        assertThat(situacoes(enviar(etapasSemExtra))).containsExactly("ACEITO");
    }

    /** Aparelho e anilhas por lado (V202): a cópia vai com a série, volta no histórico e a carga é o total dos dois lados. */
    @Test
    void montagemDoAparelhoGravaACopiaConfereACargaERemover() throws Exception {
        UUID id = UUID.randomUUID();
        Instant quando = Instant.now();
        Map<String, Object> lado = Map.of("nome", "Superior", "anilhas", List.of(Map.of("kg", 20, "quantidade", 2), Map.of("kg", 17.5, "quantidade", 1)));
        Map<String, Object> montagem = Map.of("aparelhoId", "a1", "apelido", "Inclinado A",
                "ajustes", List.of(Map.of("nome", "Banco", "posicao", 4, "limite", 8)), "esquerdo", List.of(lado), "direito", List.of(lado));

        Map<String, Object> errada = registro(UUID.randomUUID(), ws, "57.5", quando);
        errada.put("montagem", montagem);
        Map<String, Object> comPlacasEExtra = comExtra(registro(UUID.randomUUID(), ws, "115", quando), "100", "kg", "15", "kg");
        comPlacasEExtra.put("montagem", montagem);
        Map<String, Object> certa = registro(id, ws, "115", quando);
        certa.put("montagem", montagem);
        assertThat(situacoes(enviar(errada, comPlacasEExtra, certa))).containsExactly("RECUSADO", "RECUSADO", "ACEITO");

        JsonNode serie = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0);
        assertThat(serie.get("montagem").get("apelido").asString()).isEqualTo("Inclinado A");
        assertThat(serie.get("montagem").get("ajustes").get(0).get("posicao").asInt()).isEqualTo(4);
        assertThat(serie.get("montagem").get("direito").get(0).get("anilhas").get(1).get("kg").decimalValue()).isEqualByComparingTo("17.5");

        assertThat(situacoes(enviar(registro(id, ws, "60", quando.plusSeconds(5))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForMap("select montagem from execucao_serie where id = ?", id).get("montagem")).isNull();
    }

    /**
     * Perfil de resistência (passo 5): a série guarda a posição do seletor como estava no dia; progresso e recordes não misturam
     * posições, e o nome da posição (texto do aluno) só sai para quem lê dado sensível.
     */
    @Test
    void posicaoDoSeletorFicaNaSerieESeparaProgressoERecordes() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> naCinco = registro(UUID.randomUUID(), ws, "65", agora);
        naCinco.put("data", hoje.minusDays(2).toString());
        naCinco.put("montagem", comPosicao("p5", "5"));
        // Renomeou a posição depois: o registro de antes não muda.
        Map<String, Object> naTres = registro(UUID.randomUUID(), ws, "80", agora);
        naTres.put("data", hoje.minusDays(1).toString());
        naTres.put("montagem", comPosicao("p3", "Alongado"));
        Map<String, Object> semNome = registro(UUID.randomUUID(), ws, "65", agora);
        semNome.put("montagem", comPosicao("p5", " "));
        assertThat(situacoes(enviar(naCinco, naTres, semNome))).containsExactly("ACEITO", "ACEITO", "RECUSADO");

        JsonNode dias = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200);
        assertThat(dias.valueStream().map(d -> d.get("sessoes").get(0).get("exercicios").get(0).get("series").get(0)
                .get("montagem").get("perfil").get("rotulo").asString())).containsExactly("Alongado", "5");

        JsonNode progresso = api.get("/alunos/" + alunoId + "/progresso?exercicioId=" + exercicioId, treinador, 200);
        assertThat(progresso.valueStream().map(p -> p.get("perfilId").asString())).containsExactly("p5", "p3");
        assertThat(progresso.get(0).get("perfil").asString()).isEqualTo("Inclinado A · Perfil 5");

        JsonNode recordes = api.get("/aluno/painel", aluno, 200).get("recordes").get("exercicios");
        assertThat(recordes.get(exercicioId.toString())).isNull();
        assertThat(recordes.get(exercicioId + "|p5").get("maiorCarga").decimalValue()).isEqualByComparingTo("65");
        assertThat(recordes.get(exercicioId + "|p3").get("maiorCarga").decimalValue()).isEqualByComparingTo("80");
        // 80 kg na posição 3 não é recorde sobre os 65 kg da posição 5: é o primeiro dia daquela posição.
        assertThat(api.get("/recordes/semana", treinador, 200).get("total").asInt()).isZero();
    }

    private static Map<String, Object> comPosicao(String id, String rotulo) {
        return Map.of("aparelhoId", "a1", "apelido", "Inclinado A", "ajustes", List.of(), "esquerdo", List.of(), "direito", List.of(),
                "perfil", Map.of("id", id, "rotulo", rotulo));
    }

    // ---- Apoio ----

    private void assertExtra(UUID id, String baseValor, String baseUnidade, String extraValor, String extraUnidade) {
        Map<String, Object> linha = jdbc.queryForMap("select carga_base_valor, carga_base_unidade, carga_adicional_valor,"
                + " carga_adicional_unidade from execucao_serie where id = ?", id);
        if (baseValor == null) {
            assertThat(linha.values()).containsOnlyNulls();
            return;
        }
        assertThat((BigDecimal) linha.get("carga_base_valor")).isEqualByComparingTo(baseValor);
        assertThat(linha.get("carga_base_unidade")).isEqualTo(baseUnidade);
        assertThat((BigDecimal) linha.get("carga_adicional_valor")).isEqualByComparingTo(extraValor);
        assertThat(linha.get("carga_adicional_unidade")).isEqualTo(extraUnidade);
    }

    private static Map<String, Object> comExtra(Map<String, Object> r, String baseValor, String baseUnidade, String extraValor,
                                                String extraUnidade) {
        r.put("cargaExtra", Map.of("base", Map.of("valor", baseValor, "unidade", baseUnidade),
                "adicional", Map.of("valor", extraValor, "unidade", extraUnidade)));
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
