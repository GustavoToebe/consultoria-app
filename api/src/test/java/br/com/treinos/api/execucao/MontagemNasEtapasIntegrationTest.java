package br.com.treinos.api.execucao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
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
 * Peso por ponto em série com etapas (Cluster, Rest-pause; {@code docs/planos/perfil-de-resistencia.md}): uma montagem só na série,
 * conferida com a carga das etapas que a usam. Dados fictícios.
 */
@AutoConfigureMockMvc
class MontagemNasEtapasIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ExecucaoSerieRepository execucoes;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;
    private String versaoId;
    private final UUID sessao = UUID.randomUUID();
    private final UUID exercicio = UUID.randomUUID();
    private final UUID exercicioId = UUID.randomUUID();
    private final UUID cluster = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Pontos");
        ExercicioPlano maquina = new ExercicioPlano(exercicio, exercicioId, "Desenvolvimento fictício", "MAQUINA", null, null, true,
                "kg", List.of(Serie.de(cluster, "WORKING", 6, 6, Carga.de("CARGA_TRABALHO")).comTecnica(Tecnica.cluster(List.of(3, 3), 15, null))));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(null, null, List.of(new Sessao(sessao, "Segunda - Ombros", 1,
                "TREINO", null, null, null, List.of(maquina)))));
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void guardaUmaMontagemNaSerieSemDuplicarNoReenvioEDevolveNoHistorico() throws Exception {
        UUID id = UUID.randomUUID();
        Instant quando = Instant.now();
        // Montada antes da primeira etapa, como quem monta sem internet e só depois registra.
        assertThat(situacoes(enviar(registro(id, quando, false, montagem())))).containsExactly("ACEITO");
        Map<String, Object> completa = registro(id, quando.plusSeconds(60), true, montagem(), etapa(1, "200"), etapa(2, "200"));
        assertThat(situacoes(enviar(completa))).containsExactly("ACEITO");
        assertThat(situacoes(enviar(completa))).containsExactly("IGNORADO_ANTIGO");

        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select carga from execucao_serie where id = ?", BigDecimal.class, id)).isEqualByComparingTo("200");
        JsonNode serie = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0).get("series").get(0);
        assertThat(serie.get("montagem").get("esquerdo").get(1).get("nome").asString()).isEqualTo("No meio");
        assertThat(serie.get("etapas").size()).isEqualTo(2);
    }

    @Test
    void confereOTotalComAsEtapasQueUsamAMontagem() throws Exception {
        Instant agora = Instant.now();
        // Uma etapa mudada: a outra usa a montagem; a carga comum fica vazia.
        UUID umaMudada = UUID.randomUUID();
        assertThat(situacoes(enviar(registro(umaMudada, agora, true, montagem(), etapa(1, "200"), etapa(2, "180"))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select carga from execucao_serie where id = ?", BigDecimal.class, umaMudada)).isNull();
        // Ainda há etapa por fazer, que vai usar a montagem.
        assertThat(situacoes(enviar(registro(umaMudada, agora.plusSeconds(1), false, montagem(), etapa(1, "180"))))).containsExactly("ACEITO");

        JsonNode recusadas = enviar(
                registro(umaMudada, agora.plusSeconds(2), true, montagem(), etapa(1, "180"), etapa(2, "180")),
                registro(umaMudada, agora.plusSeconds(3), true, montagem(), etapa(1, "180"), naoFeita(2)));
        assertThat(situacoes(recusadas)).containsExactly("RECUSADO", "RECUSADO");
        assertThat(recusadas.get("resultados").get(0).get("motivo").asString()).isEqualTo("A carga das etapas não confere com as anilhas.");

        // Sem a lista de etapas não há o que conferir: o motivo é o das etapas, e o lote não cai.
        Map<String, Object> semLista = registro(UUID.randomUUID(), agora.plusSeconds(4), false, montagem());
        semLista.remove("etapas");
        assertThat(enviar(semLista).get("resultados").get(0).get("motivo").asString()).isEqualTo("Registre esta série etapa por etapa (atualize o app).");
    }

    /** "Minha máquina não divide o peso": a série leva só a máquina e a marca, e cada etapa vale pelo peso total dela. */
    @Test
    void maquinaQueNaoDivideNaoTravaASerieComEtapas() throws Exception {
        UUID id = UUID.randomUUID();
        Instant agora = Instant.now();
        Map<String, Object> semDivisao = Map.of("aparelhoId", "padrao-x", "apelido", "Máquina 1", "ajustes", List.of(), "esquerdo", List.of(),
                "direito", List.of(), "semDivisao", true);
        assertThat(situacoes(enviar(registro(id, agora, false, semDivisao, etapa(1, "150"))))).containsExactly("ACEITO");
        assertThat(situacoes(enviar(registro(id, agora.plusSeconds(1), true, semDivisao, etapa(1, "150"), etapa(2, "140"))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select montagem->>'semDivisao' from execucao_serie where id = ?", String.class, id)).isEqualTo("true");
    }

    /** O app sem peso por ponto nas etapas não manda montagem: grava como sempre. */
    @Test
    void registroSemMontagemContinuaComoAntes() throws Exception {
        UUID id = UUID.randomUUID();
        assertThat(situacoes(enviar(registro(id, Instant.now(), true, null, etapa(1, "180"), etapa(2, "180"))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForMap("select montagem from execucao_serie where id = ?", id).get("montagem")).isNull();
    }

    @Test
    void soMontarOPesoNaoContaComoDiaTreinado() throws Exception {
        UUID id = UUID.randomUUID();
        Instant agora = Instant.now();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        assertThat(situacoes(enviar(registro(id, agora, false, montagem())))).containsExactly("ACEITO");
        TenantContext.executarComo(consultoria, () -> {
            assertThat(execucoes.ultimoRegistro(List.of(alunoId))).isEmpty();
            assertThat(execucoes.diasComRegistro(List.of(alunoId), hoje)).isEmpty();
            assertThat(execucoes.sessoesDoUltimoDia(List.of(alunoId))).isEmpty();
            return null;
        });
        assertThat(situacoes(enviar(registro(id, agora.plusSeconds(1), false, montagem(), etapa(1, "200"))))).containsExactly("ACEITO");
        TenantContext.executarComo(consultoria, () -> {
            assertThat(execucoes.ultimoRegistro(List.of(alunoId))).hasSize(1);
            assertThat(execucoes.diasComRegistro(List.of(alunoId), hoje)).hasSize(1);
            assertThat(execucoes.sessoesDoUltimoDia(List.of(alunoId))).hasSize(1);
            return null;
        });
    }

    @Test
    void outraConsultoriaNaoGravaNoPlanoNemNoRegistroDoAluno() throws Exception {
        UUID id = UUID.randomUUID();
        Instant agora = Instant.now();
        assertThat(situacoes(enviar(registro(id, agora, false, montagem(), etapa(1, "200"))))).containsExactly("ACEITO");

        JsonNode outroTreinador = api.novoTreinador();
        UUID outroId = api.criarAluno(outroTreinador, "Aluno Fictício de Outra");
        JsonNode outro = api.convidarEEntrar(outroTreinador, outroId);
        JsonNode resposta = api.post("/aluno/execucoes/lote", outro,
                Map.of("registros", List.of(registro(id, agora.plusSeconds(9), true, montagem(), etapa(1, "200"), etapa(2, "200")))), 200);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO");
        assertThat(jdbc.queryForObject("select concluida from execucao_serie where id = ?", Boolean.class, id)).isFalse();
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, outroId)).isZero();
        api.get("/alunos/" + alunoId + "/execucoes", outroTreinador, 404);
    }

    // ---- Apoio ----

    /** 10 em cima e 90 no meio de cada lado: 200 kg. */
    private static Map<String, Object> montagem() {
        List<Map<String, Object>> lado = List.of(
                Map.of("nome", "Em cima", "anilhas", List.of(Map.of("kg", 10, "quantidade", 1))),
                Map.of("nome", "No meio", "anilhas", List.of(Map.of("kg", 20, "quantidade", 4), Map.of("kg", 10, "quantidade", 1))));
        return Map.of("aparelhoId", "padrao-x", "apelido", "Máquina 1", "ajustes", List.of(), "esquerdo", lado, "direito", lado);
    }

    private static Map<String, Object> etapa(int posicao, String carga) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("posicao", posicao);
        e.put("repeticoes", 3);
        e.put("carga", carga);
        e.put("situacao", "FEITA");
        return e;
    }

    private static Map<String, Object> naoFeita(int posicao) {
        return Map.of("posicao", posicao, "situacao", "NAO_REALIZADA");
    }

    @SafeVarargs
    private Map<String, Object> registro(UUID id, Instant quando, boolean concluida, Map<String, Object> montagem, Map<String, Object>... etapas) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", sessao.toString());
        r.put("exercicioUid", exercicio.toString());
        r.put("serieUid", cluster.toString());
        r.put("data", hoje.toString());
        r.put("concluida", concluida);
        r.put("alteradoNoAparelhoEm", quando.toString());
        r.put("etapas", new ArrayList<>(List.of(etapas)));
        if (montagem != null) {
            r.put("montagem", montagem);
        }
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
