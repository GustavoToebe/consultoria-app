package br.com.treinos.api.execucao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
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
        // Em etapas a composição é por etapa, nunca na série (E1, 1B).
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
        // Em placas, quem confere com elas é a base (100 não é 5 × 20,25).
        assertThat(motivos.get(6)).isEqualTo("A carga não confere com as placas.");
        assertThat(motivos.get(7)).isEqualTo("Série com etapas leva a carga extra em cada etapa.");
        assertThat(motivos.get(8)).isEqualTo("Série com etapas leva a carga extra em cada etapa.");
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);

        // Controle: o mesmo registro de etapas sem a composição passa (só a carga extra o recusava).
        Map<String, Object> etapasSemExtra = registro(UUID.randomUUID(), cluster, "30", agora);
        etapasSemExtra.put("etapas", List.of(etapa(1), etapa(2)));
        assertThat(situacoes(enviar(etapasSemExtra))).containsExactly("ACEITO");
    }

    /** E1, 1B: anilhas por cima das placas (a base são as placas) formam o adicional; a soma é conferida. */
    @Test
    void anilhasPorCimaDasPlacasFormamOAdicionalSemContarOEquipamento() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> naoConfere = comExtra(registro(UUID.randomUUID(), ws, "102.5", agora), "100", "kg", "2.5", "kg");
        comAnilhas(naoConfere, 1.25, 1);
        naoConfere.put("placas", 5);
        naoConfere.put("pesoDaPlacaKg", "20");
        UUID id = UUID.randomUUID();
        Map<String, Object> certa = comExtra(registro(id, ws, "102.5", agora), "100", "kg", "2.5", "kg");
        comAnilhas(certa, 1.25, 2);
        certa.put("placas", 5);
        certa.put("pesoDaPlacaKg", "20");
        assertThat(situacoes(enviar(naoConfere, certa))).containsExactly("RECUSADO", "ACEITO");

        JsonNode serie = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0);
        assertThat(serie.get("placas").asInt()).isEqualTo(5);
        assertThat(serie.get("cargaExtra").get("anilhas").get(0).get("quantidade").asInt()).isEqualTo(2);
        assertThat(serie.get("cargaExtra").get("anilhas").get(0).get("kg").decimalValue()).isEqualByComparingTo("1.25");
    }

    /** E1, 1B: Cluster e Rest-pause guardam a composição em cada etapa, com a soma conferida; 230 lb + 2,5 kg = 106,83 kg. */
    @Test
    void serieComEtapasGuardaAComposicaoPorEtapa() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> errada = registro(UUID.randomUUID(), restPause, null, agora);
        errada.put("etapas", List.of(etapaComExtra(1, "107"), etapaComExtra(2, "107")));
        UUID id = UUID.randomUUID();
        Map<String, Object> certa = registro(id, cluster, null, agora);
        certa.put("etapas", List.of(etapaComExtra(1, "106.83"), etapaComExtra(2, "106.83")));
        certa.put("referenciaCarga", "100");
        certa.put("referenciaOrigem", "BASE_DO_DIA");
        JsonNode resposta = enviar(errada, certa);
        assertThat(resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()))
                .containsExactly("RECUSADO", "ACEITO");
        assertThat(resposta.get("resultados").get(0).get("motivo").asString()).isEqualTo("A carga da etapa não confere com a base e o adicional.");
        assertThat(jdbc.queryForObject("select carga from execucao_serie where id = ?", BigDecimal.class, id)).isEqualByComparingTo("106.83");

        JsonNode etapas = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0).get("etapas");
        assertThat(etapas.get(1).get("cargaExtra").get("base").get("unidade").asString()).isEqualTo("lb");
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
        // O nome do ponto daquele dia volta com a série: o histórico o mostra mesmo que o treinador renomeie depois.
        assertThat(serie.get("montagem").get("direito").get(0).get("nome").asString()).isEqualTo("Superior");

        assertThat(situacoes(enviar(registro(id, ws, "60", quando.plusSeconds(5))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForMap("select montagem from execucao_serie where id = ?", id).get("montagem")).isNull();
    }

    /**
     * Perfil de resistência (passo 5): a série guarda a posição da alavanca como estava no dia; progresso e recordes não misturam
     * posições, e o nome da posição (texto do aluno) só sai para quem lê dado sensível.
     */
    @Test
    void posicaoDaAlavancaFicaNaSerieESeparaProgressoERecordes() throws Exception {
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
        // O grupo de comparação é o aparelho e, se informada, a posição.
        assertThat(progresso.valueStream().map(p -> p.get("perfilId").asString())).containsExactly("a1|p5", "a1|p3");
        assertThat(progresso.get(0).get("perfil").asString()).isEqualTo("Inclinado A · Perfil 5");

        JsonNode recordes = api.get("/aluno/painel", aluno, 200).get("recordes").get("exercicios");
        assertThat(recordes.get(exercicioId.toString())).isNull();
        assertThat(recordes.get(exercicioId + "|a1|p5").get("maiorCarga").decimalValue()).isEqualByComparingTo("65");
        assertThat(recordes.get(exercicioId + "|a1|p3").get("maiorCarga").decimalValue()).isEqualByComparingTo("80");
        // 80 kg na posição 3 não é recorde sobre os 65 kg da posição 5: é o primeiro dia daquela posição.
        assertThat(api.get("/recordes/semana", treinador, 200).get("total").asInt()).isZero();
    }

    /**
     * A primeira máquina do exercício (id {@code padrao-}, criada sem nome) é a de sempre: anotar só um ajuste não separa o
     * aluno do histórico sem montagem. Outra máquina continua à parte.
     */
    @Test
    void primeiraMaquinaSemAlavancaNaoSeparaDoHistoricoSemMontagem() throws Exception {
        Instant agora = Instant.now();
        Map<String, Object> antes = registro(UUID.randomUUID(), ws, "65", agora);
        antes.put("data", hoje.minusDays(2).toString());
        Map<String, Object> comBanco = registro(UUID.randomUUID(), ws, "80", agora);
        comBanco.put("data", hoje.minusDays(1).toString());
        comBanco.put("montagem", comMaquina("padrao-" + exercicioId));
        Map<String, Object> deHoje = registro(UUID.randomUUID(), ws, "90", agora);
        deHoje.put("montagem", comMaquina("padrao-" + exercicioId));
        assertThat(situacoes(enviar(antes, comBanco, deHoje))).containsExactly("ACEITO", "ACEITO", "ACEITO");

        JsonNode painel = api.get("/aluno/painel", aluno, 200);
        assertThat(painel.get("recordes").get("exercicios").propertyNames()).containsExactly(exercicioId.toString());
        assertThat(painel.get("recordes").get("exercicios").get(exercicioId.toString()).get("maiorCarga").decimalValue())
                .isEqualByComparingTo("80");
        JsonNode progresso = api.get("/alunos/" + alunoId + "/progresso?exercicioId=" + exercicioId, treinador, 200);
        assertThat(progresso.valueStream().map(p -> p.path("perfilId").asString(null))).containsExactly(null, null, null);
        // 90 kg hoje bate os 80 e os 65: é o mesmo grupo.
        assertThat(api.get("/recordes/semana", treinador, 200).get("total").asInt()).isPositive();

        Map<String, Object> outra = registro(UUID.randomUUID(), ws, "40", agora.plusSeconds(1));
        outra.put("data", hoje.minusDays(3).toString());
        outra.put("montagem", comMaquina("a2"));
        assertThat(situacoes(enviar(outra))).containsExactly("ACEITO");
        assertThat(api.get("/aluno/painel", aluno, 200).get("recordes").get("exercicios").propertyNames())
                .containsExactlyInAnyOrder(exercicioId.toString(), exercicioId + "|a2");
    }

    /**
     * Pedido × feito: a série volta com o peso por ponto que o plano pedia e com "a máquina não divide", guardados separados. A
     * montagem só com a máquina (sem anilhas) é aceita, e sem {@code ALUNO_SENSIVEL_LER} nenhum dos dois sai.
     */
    @Test
    void historicoTrazOPesoPorPontoPedidoEAMaquinaQueNaoDivide() throws Exception {
        alunoId = api.criarAluno(treinador, "Aluno Fictício Pontos");
        ExercicioPlano remada = new ExercicioPlano(exercicio, exercicioId, "Remada fictícia", "MAQUINA", null, null, true, "kg",
                List.of(Serie.de(ws, "WORKING", 6, 8, Carga.de("CARGA_TRABALHO")), Serie.de(cluster, "WORKING", 6, 8, Carga.de("CARGA_TRABALHO"))
                        .comPerfil(new PerfilPrescrito(null, "sem divisão nesta"))))
                .comPerfil(new PerfilPrescrito(List.of(new PontoDaDivisao("Em cima", 70), new PontoDaDivisao("Embaixo", 30)), null));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(null, null, List.of(new Sessao(sessao, "Segunda - Costas", 1,
                "TREINO", null, null, null, List.of(remada)))));
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        Map<String, Object> semDivisao = registro(UUID.randomUUID(), ws, "80", Instant.now());
        Map<String, Object> maquina = new LinkedHashMap<>(comMaquina("padrao-" + exercicioId));
        maquina.put("semDivisao", true);
        semDivisao.put("montagem", maquina);
        assertThat(situacoes(enviar(semDivisao, registro(UUID.randomUUID(), cluster, "60", Instant.now())))).containsExactly("ACEITO", "ACEITO");

        String rota = "/alunos/" + alunoId + "/execucoes";
        JsonNode series = api.get(rota, treinador, 200).get(0).get("sessoes").get(0).get("exercicios").get(0).get("series");
        assertThat(series.get(0).get("montagem").get("semDivisao").asBoolean()).isTrue();
        assertThat(series.get(0).get("divisaoPedida").valueStream().map(p -> p.get("nome").asString() + " " + p.get("percentual").asInt()))
                .containsExactly("Em cima 70", "Embaixo 30");
        assertThat(series.get(1).has("divisaoPedida")).isFalse();

        UUID usuario = UUID.fromString(treinador.path("usuario").path("id").asString());
        // Quem lê registros sem ALUNO_SENSIVEL_LER: o Assistente, com REGISTRO_LER a mais.
        jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                + " and p.nome='Assistente'", usuario);
        jdbc.update("insert into perfil_permissao(perfil_id, codigo) select perfil_id, 'REGISTRO_LER' from usuario where id=?", usuario);
        JsonNode semPermissao = api.get(rota, treinador, 200).get(0).get("sessoes").get(0).get("exercicios").get(0).get("series").get(0);
        assertThat(semPermissao.path("montagem").isObject()).isFalse();
        assertThat(semPermissao.has("divisaoPedida")).isFalse();
    }

    private static Map<String, Object> comMaquina(String aparelhoId) {
        return Map.of("aparelhoId", aparelhoId, "apelido", "Máquina 1", "ajustes", List.of(Map.of("nome", "Banco", "posicao", 4)),
                "esquerdo", List.of(), "direito", List.of());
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

    private static void comAnilhas(Map<String, Object> r, double kg, int quantidade) {
        Map<Object, Object> extra = new LinkedHashMap<>((Map<?, ?>) r.get("cargaExtra"));
        extra.put("anilhas", List.of(Map.of("kg", kg, "quantidade", quantidade)));
        r.put("cargaExtra", extra);
    }

    private static Map<String, Object> etapaComExtra(int posicao, String carga) {
        Map<String, Object> e = etapa(posicao);
        e.put("carga", carga);
        return comExtra(e, "230", "lb", "2.5", "kg");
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
