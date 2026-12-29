package br.com.treinos.api.primeirospassos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Primeiros passos (V291): o feito vem do dado real da consultoria, o conferido vale para todos e o dispensado só para a pessoa. */
@AutoConfigureMockMvc
class PrimeirosPassosIntegrationTest extends AbstractIntegrationTest {

    private static final String PASSOS = "/primeiros-passos";
    private static final String DISPENSADO = PASSOS + "/marcas/DISPENSADO";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void consultoriaNovaNaoTemNadaFeito() throws Exception {
        JsonNode r = api.get(PASSOS, admin, 200);
        assertThat(feitos(r)).isEmpty();
        assertThat(r.path("dispensado").asBoolean()).isFalse();
        assertThat(r.path("alunoId").isNull()).isTrue();
        assertThat(r.path("plano").isNull()).isTrue();
    }

    @Test
    void cadaPassoApareceFeitoPeloDadoReal() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício");
        JsonNode r = api.get(PASSOS, admin, 200);
        assertThat(feitos(r)).containsExactly("ALUNO");
        assertThat(r.path("alunoId").asString()).isEqualTo(aluno.toString());

        // Plano só conta publicado.
        String rascunho = api.post("/alunos/" + aluno + "/planos-treino", admin, Map.of("titulo", "Só rascunho"), 200).path("id").asString();
        r = api.get(PASSOS, admin, 200);
        assertThat(feitos(r)).containsExactly("ALUNO", "TREINO");
        assertThat(r.path("plano").isNull()).isTrue();
        String publicado = api.publicarTreino(admin, aluno, ApiDeTeste.treino().conteudo()).path("plano").path("id").asString();
        r = api.get(PASSOS, admin, 200);
        assertThat(feitos(r)).containsExactly("ALUNO", "PLANO", "TREINO");
        assertThat(r.path("plano").path("tipo").asString()).isEqualTo("treino");
        assertThat(r.path("plano").path("id").asString()).isEqualTo(publicado).isNotEqualTo(rascunho);

        // O convite gerado já é "mandar o acesso", mesmo sem o aluno ter entrado.
        api.post("/alunos/" + aluno + "/convite", admin, null, 200);
        assertThat(feitos(api.get(PASSOS, admin, 200))).containsExactly("ACESSO", "ALUNO", "PLANO", "TREINO");

        UUID consultoria = consultoriaDe(admin);
        jdbc.update("update consultoria set cor_primaria = '#1F6FEB', dias_atualizacao_padrao = 15 where id = ?", consultoria);
        api.post("/financeiro/planos", admin, Map.of("nome", "Plano fictício", "valorCentavos", 10_000, "periodicidade", "MENSAL"), 200);
        api.post("/contratos/modelos", admin, Map.of("nome", "Contrato fictício", "texto", "Texto fictício do contrato."), 201);
        membro(Set.of("ALUNO_LER"));
        assertThat(feitos(api.get(PASSOS, admin, 200))).containsExactly("ACESSO", "ALUNO", "CONTRATO", "EQUIPE", "FREQUENCIA", "MARCA",
                "PLANO", "PLANO_COMERCIAL", "TREINO");
    }

    @Test
    void quemNaoVeOFinanceiroNemOsContratosNaoFicaSabendoDeles() throws Exception {
        api.post("/financeiro/planos", admin, Map.of("nome", "Plano fictício", "valorCentavos", 10_000, "periodicidade", "MENSAL"), 200);
        api.post("/contratos/modelos", admin, Map.of("nome", "Contrato fictício", "texto", "Texto fictício do contrato."), 201);
        JsonNode membro = membro(Set.of("ALUNO_LER"));
        assertThat(feitos(api.get(PASSOS, membro, 200))).containsExactly("EQUIPE");
        assertThat(feitos(api.get(PASSOS, admin, 200))).contains("PLANO_COMERCIAL", "CONTRATO");
    }

    @Test
    void treinoEDietaMontadosContamMesmoEmRascunho() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício");
        api.post("/alunos/" + aluno + "/planos-dieta", admin, Map.of("titulo", "Dieta fictícia"), 200);
        assertThat(feitos(api.get(PASSOS, admin, 200))).containsExactly("ALUNO", "DIETA");
        assertThat(feitos(api.get(PASSOS, api.novoTreinador(), 200))).isEmpty();
    }

    @Test
    void comATravaOAlunoEOPlanoSaoSoOsDaPessoa() throws Exception {
        UUID alheio = api.criarAluno(admin, "Aluno de outro responsável");
        api.publicarTreino(admin, alheio, ApiDeTeste.treino().conteudo());
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado fictício", "soAlunosProprios", true,
                "permissoes", Set.of("ALUNO_LER", "TREINO_LER")), 200).path("id").asString();
        JsonNode r = api.get(PASSOS, entrar(perfil), 200);
        // O feito é da consultoria toda; os ids, não.
        assertThat(feitos(r)).contains("ALUNO", "PLANO");
        assertThat(r.path("alunoId").isNull()).isTrue();
        assertThat(r.path("plano").isNull()).isTrue();
    }

    @Test
    void conferidoValeParaTodosDispensadoSoParaAPessoaENadaPassaDeConsultoria() throws Exception {
        JsonNode membro = membro(Set.of("ALUNO_LER"));
        JsonNode outra = api.novoTreinador();
        api.put(PASSOS + "/marcas/METODOLOGIA", admin, null, 204);
        api.put(PASSOS + "/marcas/METODOLOGIA", admin, null, 204);
        api.put(DISPENSADO, admin, null, 204);

        assertThat(api.get(PASSOS, admin, 200).path("dispensado").asBoolean()).isTrue();
        JsonNode doMembro = api.get(PASSOS, membro, 200);
        assertThat(feitos(doMembro)).contains("METODOLOGIA");
        assertThat(doMembro.path("dispensado").asBoolean()).isFalse();
        JsonNode deFora = api.get(PASSOS, outra, 200);
        assertThat(feitos(deFora)).isEmpty();
        assertThat(deFora.path("dispensado").asBoolean()).isFalse();

        // "Mostrar no Início de novo": idempotente e só o dispensado; o conferido fica.
        api.delete(DISPENSADO, admin, 204);
        api.delete(DISPENSADO, admin, 204);
        JsonNode deVolta = api.get(PASSOS, admin, 200);
        assertThat(deVolta.path("dispensado").asBoolean()).isFalse();
        assertThat(feitos(deVolta)).contains("METODOLOGIA");
    }

    @Test
    void marcaDesconhecidaDa400SemLogin401EAluno403() throws Exception {
        api.put(PASSOS + "/marcas/QUALQUER", admin, null, 400);
        api.get(PASSOS, null, 401);
        api.put(DISPENSADO, null, null, 401);
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Aluno Fictício"));
        api.get(PASSOS, aluno, 403);
        api.put(DISPENSADO, aluno, null, 403);
        api.delete(DISPENSADO, aluno, 403);
    }

    // ---- apoio ----

    private static List<String> feitos(JsonNode estado) {
        List<String> fatos = new ArrayList<>();
        estado.path("feitos").forEach(n -> fatos.add(n.asString()));
        return fatos;
    }

    private UUID consultoriaDe(JsonNode quem) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class,
                UUID.fromString(quem.path("usuario").path("id").asString()));
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        return entrar(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString());
    }

    private JsonNode entrar(String perfilId) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfilId), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
