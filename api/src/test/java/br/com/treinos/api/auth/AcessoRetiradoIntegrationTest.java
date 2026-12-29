package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** O código do 401 da renovação: só quem perdeu o acesso, apresentando o próprio refresh, recebe {@code ACESSO_RETIRADO}. */
@AutoConfigureMockMvc
class AcessoRetiradoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private String recusa(String refresh) throws Exception {
        return api.ler(mvc.perform(post("/auth/refresh").header("X-Treinos-Cliente", "nativo")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("refreshToken", refresh))))
                .andExpect(status().isUnauthorized()).andReturn()).path("codigo").asString();
    }

    private static String refreshDe(JsonNode sessao) {
        return sessao.path("refreshToken").asString();
    }

    @Test
    void acessoDesativadoTemCodigoProprioEReativadoVoltaAoComum() throws Exception {
        UUID alunoId = api.criarAluno(treinador, "Aluno Fictício");
        String refresh = refreshDe(api.convidarEEntrar(treinador, alunoId));

        api.post("/alunos/" + alunoId + "/acesso/desativar", treinador, Map.of("motivo", "MANUAL"), 200);
        assertThat(recusa(refresh)).isEqualTo("ACESSO_RETIRADO");
        assertThat(recusa(refresh)).as("repetir não apaga a marca").isEqualTo("ACESSO_RETIRADO");

        api.post("/alunos/" + alunoId + "/acesso/reativar", treinador, null, 200);
        assertThat(recusa(refresh)).isEqualTo("SESSAO_EXPIRADA");
    }

    @Test
    void alunoInativadoEDepoisAnonimizado() throws Exception {
        UUID alunoId = api.criarAluno(treinador, "Aluno Fictício");
        String refresh = refreshDe(api.convidarEEntrar(treinador, alunoId));

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        assertThat(recusa(refresh)).isEqualTo("ACESSO_RETIRADO");
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício"), 200);
        assertThat(recusa(refresh)).isEqualTo("ACESSO_RETIRADO");
    }

    /** A rotação concorrente com a desativação grava o refresh novo sem a marca. */
    @Test
    void refreshSemMarcaDeUsuarioInativoTambemDizQueFoiRetirado() throws Exception {
        UUID alunoId = api.criarAluno(treinador, "Aluno Fictício");
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        String sujeito = aluno.path("usuario").path("id").asString();

        api.post("/alunos/" + alunoId + "/acesso/desativar", treinador, Map.of("motivo", "MANUAL"), 200);
        assertThat(jdbc.update("update plataforma.refresh_token set sujeito = ? where sujeito = ?",
                sujeito, "retirado:" + sujeito)).isPositive();

        assertThat(recusa(refreshDe(aluno))).isEqualTo("ACESSO_RETIRADO");
    }

    /** O único caminho que anonimiza sem inativar antes: "Excluir minha conta". */
    @Test
    void alunoQueExcluiuAPropriaConta() throws Exception {
        JsonNode aluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Fictício"));

        api.post("/aluno/conta/excluir", aluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(recusa(refreshDe(aluno))).isEqualTo("ACESSO_RETIRADO");
    }

    @Test
    void membroDesativadoMesmoComARespostaDaRotacaoPerdida() throws Exception {
        String perfil = api.post("/perfis", treinador,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", CatalogoPermissoes.comDependencias(Set.of("ALUNO_LER"))), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        // O servidor rotacionou e a resposta se perdeu: o aparelho ficou com o refresh antigo.
        api.post("/auth/refresh", null, Map.of("refreshToken", refreshDe(membro)), 200);

        api.put("/usuarios/" + membro.path("usuario").path("id").asString(), treinador,
                Map.of("nome", "Membro fictício", "perfilId", perfil, "ativo", false), 200);
        assertThat(recusa(refreshDe(membro))).isEqualTo("ACESSO_RETIRADO");
    }

    @Test
    void refreshReenviadoOuDesconhecidoNaoDizNadaDaConta() throws Exception {
        String refresh = refreshDe(api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Fictício")));
        api.post("/auth/refresh", null, Map.of("refreshToken", refresh), 200);

        assertThat(recusa(refresh)).as("resposta perdida na rotação").isEqualTo("SESSAO_EXPIRADA");
        assertThat(recusa("refresh-que-nunca-existiu")).isEqualTo("SESSAO_EXPIRADA");
    }
}
