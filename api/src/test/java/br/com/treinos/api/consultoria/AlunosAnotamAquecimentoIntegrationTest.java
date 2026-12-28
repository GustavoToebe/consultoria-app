package br.com.treinos.api.consultoria;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.atualizacoes.ResumoPeriodoService;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Alunos anotam aquecimento e feeder" (V238): a opção da consultoria (rota própria e {@code GET /eu}) e o registro
 * dessas séries, que é aceito sem duplicar e não entra em conclusão, dias com treino, recorde, carga anterior nem "x de y". Só dados fictícios.
 */
@AutoConfigureMockMvc
class AlunosAnotamAquecimentoIntegrationTest extends AbstractIntegrationTest {

    private static final String CAMPO = "alunosAnotamAquecimento";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private ResumoPeriodoService resumos;
    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private static final String ROTA = "/consultoria/alunos-anotam-aquecimento";
    private static final String ACAO = "ANOTACAO_DO_AQUECIMENTO_ALTERADA";

    private boolean salvar(JsonNode quem, boolean valor) throws Exception {
        return api.put(ROTA, quem, Map.of(CAMPO, valor), 200).get(CAMPO).asBoolean();
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int eventos() {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and consultoria_id = "
                + "(select consultoria_id from usuario where email = ?)", Integer.class, ACAO,
                treinador.get("usuario").get("email").asString());
    }

    @Test
    void nasceDesligadaValeNoEuSoDaPropriaConsultoriaEMudaQuemEditaMetodologia() throws Exception {
        JsonNode aluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Aquecimento Fictício"));
        JsonNode outro = api.novoTreinador();
        JsonNode alunoDoOutro = api.convidarEEntrar(outro, api.criarAluno(outro, "Aluno Outro Fictício"));
        assertThat(api.get("/consultoria", treinador, 200).get(CAMPO).asBoolean()).isFalse();
        assertThat(api.get("/eu", aluno, 200).get(CAMPO).asBoolean()).isFalse();
        assertThat(api.get("/eu", treinador, 200).has(CAMPO)).as("o treinador lê em GET /consultoria").isFalse();

        JsonNode editor = membro(Set.of("MODELO_ALTERAR"));
        assertThat(salvar(editor, true)).as("não precisa ser Administrador").isTrue();
        assertThat(salvar(editor, true)).isTrue();
        assertThat(eventos()).as("só audita quando muda").isEqualTo(1);
        assertThat(api.get("/consultoria", editor, 200).get(CAMPO).asBoolean()).isTrue();
        assertThat(api.get("/eu", aluno, 200).get(CAMPO).asBoolean()).isTrue();
        assertThat(api.get("/eu", alunoDoOutro, 200).get(CAMPO).asBoolean()).isFalse();
        assertThat(api.get("/consultoria", outro, 200).get(CAMPO).asBoolean()).isFalse();

        api.put(ROTA, membro(Set.of("MODELO_LER", "TREINO_LER")), Map.of(CAMPO, false), 403);
        api.put(ROTA, aluno, Map.of(CAMPO, false), 403);
        api.put(ROTA, treinador, Map.of(), 400);
        assertThat(api.get("/eu", aluno, 200).get(CAMPO).asBoolean()).isTrue();

        assertThat(salvar(treinador, false)).isFalse();
        assertThat(api.get("/eu", aluno, 200).get(CAMPO).asBoolean()).isFalse();
        assertThat(eventos()).isEqualTo(2);
    }

    @Test
    void registroDeAquecimentoEFeederNaoDuplicaNemEntraEmRecordeCargaAnteriorOuContagem() throws Exception {
        UUID alunoId = api.criarAluno(treinador, "Aluno Registro Fictício");
        UUID sessao = UUID.randomUUID();
        UUID exercicio = UUID.randomUUID();
        UUID exercicioId = UUID.randomUUID();
        UUID aquecimento = UUID.randomUUID();
        UUID feeder = UUID.randomUUID();
        UUID trabalho = UUID.randomUUID();
        ExercicioPlano ex = new ExercicioPlano(exercicio, exercicioId, "Remada baixa na polia", "MAQUINA", null, null, true, "kg",
                List.of(Serie.de(aquecimento, "WARM_UP", 10, 15, Carga.percentual("PERCENTUAL_WS", 40, null)),
                        Serie.de(feeder, "FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 50, null)),
                        Serie.de(trabalho, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO"))));
        api.publicarTreino(treinador, alunoId, new ConteudoTreino("Objetivo fictício", null,
                List.of(new Sessao(sessao, "Segunda - Costas", 1, "TREINO", null, null, null, List.of(ex)))));
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        String versao = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        LocalDate dia = LocalDate.now(Fuso.BRASILIA).minusDays(1);

        // Carga maior que a de trabalho, de propósito: se entrasse em alguma conta, apareceria.
        List<Map<String, Object>> lote = List.of(registro(versao, sessao, exercicio, aquecimento, dia, "200"),
                registro(versao, sessao, exercicio, feeder, dia, "150"),
                registro(versao, sessao, exercicio, trabalho, dia, "60"));
        assertThat(situacoes(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", lote), 200))).containsOnly("ACEITO");
        assertThat(situacoes(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", lote), 200))).doesNotContain("RECUSADO");
        assertThat(banco.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId)).isEqualTo(3);

        JsonNode painel = api.get("/aluno/painel", aluno, 200);
        assertThat(painel.get("recordes").get("exercicios").get(exercicioId.toString()).get("maiorCarga").decimalValue())
                .isEqualByComparingTo("60");
        assertThat(painel.get("ultimasCargas").get(exercicioId.toString()).get("carga").decimalValue()).isEqualByComparingTo("60");

        // Num treino com série de trabalho, anotar só aquecimento e feeder não libera a conclusão nem faz o dia contar.
        LocalDate anteontem = dia.minusDays(1);
        assertThat(situacoes(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(
                registro(versao, sessao, exercicio, aquecimento, anteontem, "20"),
                registro(versao, sessao, exercicio, feeder, anteontem, "30"))), 200))).containsOnly("ACEITO");
        JsonNode recusada = api.post("/aluno/sessoes-concluidas", aluno,
                Map.of("registros", List.of(conclusao(versao, sessao, anteontem))), 200);
        assertThat(situacoes(recusada)).containsExactly("RECUSADO");
        assertThat(recusada.get("resultados").get(0).get("codigo").asString()).isEqualTo("SEM_SERIES_MARCADAS");
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        assertThat(TenantContext.executarComo(consultoria, () -> resumos.calcular(alunoId, anteontem, dia)).diasComTreino())
                .isEqualTo(1);
        assertThat(TenantContext.executarComo(consultoria, () -> resumos.diasComTreino(
                List.of(new ResumoPeriodoService.Janela(alunoId, alunoId, anteontem, dia)))).get(alunoId)).isEqualTo(1L);

        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", aluno,
                Map.of("registros", List.of(conclusao(versao, sessao, dia))), 200))).containsExactly("ACEITO");
        JsonNode linha = api.get("/alunos/" + alunoId + "/sessoes-concluidas", treinador, 200).get("sessoes").get(0);
        assertThat(linha.get("seriesFeitas").asInt()).isEqualTo(1);
        assertThat(linha.get("seriesPrevistas").asInt()).isEqualTo(1);
        JsonNode daLista = api.get("/treinos-concluidos?alunoId=" + alunoId, treinador, 200).get("itens").get(0);
        assertThat(daLista.get("seriesFeitas").asInt()).isEqualTo(1);
        assertThat(daLista.get("seriesPrevistas").asInt()).isEqualTo(1);
    }

    private static Map<String, Object> conclusao(String versao, UUID sessao, LocalDate data) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("id", UUID.randomUUID().toString());
        c.put("planoVersaoId", versao);
        c.put("sessaoUid", sessao.toString());
        c.put("data", data.toString());
        c.put("concluida", true);
        c.put("resultado", "COMPLETA");
        c.put("alteradoNoAparelhoEm", Instant.now().toString());
        return c;
    }

    private static Map<String, Object> registro(String versao, UUID sessao, UUID exercicio, UUID serie, LocalDate data, String carga) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", versao);
        r.put("sessaoUid", sessao.toString());
        r.put("exercicioUid", exercicio.toString());
        r.put("serieUid", serie.toString());
        r.put("data", data.toString());
        r.put("carga", carga);
        r.put("repeticoes", 10);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(x -> x.get("situacao").asString()).toList();
    }
}
