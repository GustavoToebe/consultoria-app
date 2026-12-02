package br.com.treinos.api.execucao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Alternativa;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Troca livre na sincronização (V131, D10 e D11 de {@code docs/planos/placas-no-aluno.md}): com a opção da consultoria
 * ligada, a série aceita qualquer exercício ATIVO da biblioteca da mesma consultoria e do mesmo tipo (cardio só por
 * cardio); desligada, só as alternativas do plano. Exercícios fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class TrocaLivreNaSincronizacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;
    private String versaoId;
    private UUID principalId;
    private UUID alternativaId;
    private UUID daBibliotecaId;
    private String nomeDaBiblioteca;
    private final UUID sessao = UUID.randomUUID();
    private final UUID exercicio = UUID.randomUUID();
    private final UUID fs = UUID.randomUUID();
    private final UUID ws = UUID.randomUUID();
    private final UUID backOff = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        principalId = novoExercicio(treinador, "Principal fictício", "MAQUINA");
        alternativaId = novoExercicio(treinador, "Alternativa fictícia", "LIVRE");
        nomeDaBiblioteca = "Da biblioteca fictício " + UUID.randomUUID();
        daBibliotecaId = novoExercicio(treinador, nomeDaBiblioteca, "LIVRE");
        alunoId = api.criarAluno(treinador, "Aluno Fictício Troca Livre");
        List<Serie> series = List.of(
                Serie.de(fs, "FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 50, null)),
                Serie.de(ws, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO")),
                Serie.de(backOff, "BACK_OFF", 6, 8, Carga.percentual("PERCENTUAL_WS", 85, null)));
        ExercicioPlano ex = new ExercicioPlano(exercicio, principalId, "Principal fictício", "MAQUINA", null, null, true,
                "kg", series).comAlternativas(List.of(new Alternativa(alternativaId, "Alternativa fictícia", null)));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(null, null,
                List.of(new Sessao(sessao, "Segunda - Costas", 1, "TREINO", null, null, null, List.of(ex)))));
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void opcaoLigadaAceitaExercicioDaBibliotecaComONomeDeleNoHistoricoEDesfazerVoltaAoPlano() throws Exception {
        UUID id = UUID.randomUUID();
        Instant quando = Instant.now();
        assertThat(situacoes(enviar(registro(id, ws, daBibliotecaId, quando)))).containsExactly("ACEITO");
        assertThat(exercicioDaLinha(id)).isEqualTo(daBibliotecaId);

        JsonNode feito = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0).get("sessoes").get(0)
                .get("exercicios").get(0);
        assertThat(feito.get("exercicioId").asString()).isEqualTo(daBibliotecaId.toString());
        assertThat(feito.get("nome").asString()).isEqualTo(nomeDaBiblioteca);

        assertThat(situacoes(enviar(registro(id, ws, principalId, quando.plusSeconds(60))))).containsExactly("ACEITO");
        assertThat(exercicioDaLinha(id)).isEqualTo(principalId);
    }

    @Test
    void opcaoDesligadaRecusaExercicioDaBibliotecaMasAAlternativaDoPlanoContinuaValendo() throws Exception {
        jdbc.update("update consultoria set aluno_troca_livre = false where id = (select consultoria_id from aluno where id = ?)",
                alunoId);
        JsonNode resposta = enviar(registro(UUID.randomUUID(), ws, daBibliotecaId, Instant.now()),
                registro(UUID.randomUUID(), fs, alternativaId, Instant.now()));
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "ACEITO");
        assertThat(resposta.get("resultados").get(0).get("motivo").asString()).doesNotContain(daBibliotecaId.toString());
    }

    @Test
    void exercicioDeOutraConsultoriaArquivadoInexistenteOuDeOutroTipoERecusado() throws Exception {
        UUID deOutra = novoExercicio(api.novoTreinador(), "De outra consultoria fictício", "LIVRE");
        UUID arquivado = novoExercicio(treinador, "Arquivado fictício", "LIVRE");
        jdbc.update("update exercicio set ativo = false where id = ?", arquivado);
        UUID cardio = novoExercicio(treinador, "Esteira fictícia", "CARDIO");

        JsonNode resposta = enviar(registro(UUID.randomUUID(), ws, deOutra, Instant.now()),
                registro(UUID.randomUUID(), ws, arquivado, Instant.now()),
                registro(UUID.randomUUID(), ws, UUID.randomUUID(), Instant.now()),
                registro(UUID.randomUUID(), ws, cardio, Instant.now()));
        assertThat(situacoes(resposta)).containsOnly("RECUSADO");
        resposta.get("resultados").valueStream().forEach(r ->
                assertThat(r.get("motivo").asString()).isEqualTo("O exercício escolhido não está disponível para esta troca."));
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isZero();
    }

    @Test
    void loteComVariosExerciciosDaBibliotecaResolveTodosDeUmaVez() throws Exception {
        UUID outro = novoExercicio(treinador, "Outro da biblioteca fictício", "PESO_CORPORAL");
        UUID mais = novoExercicio(treinador, "Mais um da biblioteca fictício", "ELASTICO");
        Map<String, Object> ontem = registro(UUID.randomUUID(), ws, alternativaId, Instant.now());
        ontem.put("data", hoje.minusDays(1).toString());
        JsonNode resposta = enviar(registro(UUID.randomUUID(), fs, daBibliotecaId, Instant.now()),
                registro(UUID.randomUUID(), ws, outro, Instant.now()),
                registro(UUID.randomUUID(), backOff, mais, Instant.now()),
                ontem,
                registro(UUID.randomUUID(), backOff, UUID.randomUUID(), Instant.now()));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "ACEITO", "ACEITO", "ACEITO", "RECUSADO");
        assertThat(jdbc.queryForList("select exercicio_id from execucao_serie where aluno_id = ? and data = ?", UUID.class,
                alunoId, hoje)).containsExactlyInAnyOrder(daBibliotecaId, outro, mais);
    }

    @Test
    void reenvioDeTrocaJaAceitaNaoViraRecusadoDepoisDeDesligarOuArquivarMasRegistroNovoSim() throws Exception {
        UUID outro = novoExercicio(treinador, "Outro da biblioteca fictício", "LIVRE");
        UUID id = UUID.randomUUID();
        UUID arquivadoDepois = UUID.randomUUID();
        Instant quando = Instant.now();
        Map<String, Object> aceito = registro(id, ws, daBibliotecaId, quando);
        Map<String, Object> doOutro = registro(arquivadoDepois, backOff, outro, quando);
        assertThat(situacoes(enviar(aceito, doOutro))).containsExactly("ACEITO", "ACEITO");

        jdbc.update("update consultoria set aluno_troca_livre = false where id = (select consultoria_id from aluno where id = ?)",
                alunoId);
        jdbc.update("update exercicio set ativo = false where id = ?", outro);
        Map<String, Object> editado = registro(id, ws, daBibliotecaId, quando.plusSeconds(60));
        editado.put("repeticoes", 9);
        // Mesmo id com outro exercício e um id novo: a trava vale (só o exercício já gravado passa).
        Map<String, Object> trocouDeNovo = registro(id, ws, outro, quando.plusSeconds(120));
        Map<String, Object> novo = registro(UUID.randomUUID(), fs, daBibliotecaId, quando);
        JsonNode resposta = enviar(aceito, registro(arquivadoDepois, backOff, outro, quando), editado, trocouDeNovo, novo);
        assertThat(situacoes(resposta)).containsExactly("IGNORADO_ANTIGO", "IGNORADO_ANTIGO", "ACEITO", "RECUSADO", "RECUSADO");
        assertThat(jdbc.queryForObject("select repeticoes from execucao_serie where id = ?", Integer.class, id)).isEqualTo(9);
        assertThat(exercicioDaLinha(id)).isEqualTo(daBibliotecaId);
    }

    // ---- Apoio ----

    private UUID exercicioDaLinha(UUID id) {
        return jdbc.queryForObject("select exercicio_id from execucao_serie where id = ?", UUID.class, id);
    }

    private UUID novoExercicio(JsonNode dono, String nome, String modalidade) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        corpo.put("modalidade", modalidade);
        return UUID.fromString(api.post("/exercicios", dono, corpo, 200).get("id").asString());
    }

    private Map<String, Object> registro(UUID id, UUID serieUid, UUID exercicioId, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", sessao.toString());
        r.put("exercicioUid", exercicio.toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", hoje.toString());
        r.put("carga", "40");
        r.put("repeticoes", 8);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", quando.toString());
        r.put("exercicioId", exercicioId.toString());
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
