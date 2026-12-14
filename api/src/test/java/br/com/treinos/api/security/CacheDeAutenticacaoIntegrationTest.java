package br.com.treinos.api.security;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@link CacheDeAutenticacao} com o Hibernate de verdade: a requisição anterior deixa o usuário no cache e a mudança gravada vale
 * na requisição seguinte, sem esperar os 10 s (invalidação no commit). Dados fictícios.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.autenticacao.cache-ttl=10s") // o perfil test desliga o cache
class CacheDeAutenticacaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
    }

    private JsonNode perfil(Set<String> permissoes) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", "Perfil do cache " + java.util.UUID.randomUUID(), "permissoes", permissoes), 200);
    }

    private JsonNode membro(JsonNode perfil) throws Exception {
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("cache"),
                "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void desativarOMembroDerrubaOBearerNaHora() throws Exception {
        admin = api.novoTreinador();
        var p = perfil(Set.of("ALUNO_LER"));
        var membro = membro(p);
        api.get("/eu", membro, 200); // agora está no cache
        api.put("/usuarios/" + membro.path("usuario").path("id").asString(), admin,
                Map.of("nome", "Membro fictício", "perfilId", p.path("id").asString(), "ativo", false), 200);
        api.get("/eu", membro, 401);
    }

    @Test
    void ganharPermissaoNoPerfilValeNaHoraComOMesmoToken() throws Exception {
        admin = api.novoTreinador();
        var p = perfil(Set.of("ALUNO_LER"));
        var membro = membro(p);
        assertThat(api.get("/eu", membro, 200).path("permissoes").toString()).doesNotContain("ALUNO_ALTERAR");
        // Só a coleção de permissões muda (sem cv): o UPDATE da versão do perfil invalida a consultoria inteira.
        api.put("/perfis/" + p.path("id").asString(), admin, Map.of("nome", p.path("nome").asString(),
                "permissoes", Set.of("ALUNO_LER", "ALUNO_ALTERAR"), "versao", p.path("versao").asLong()), 200);
        assertThat(api.get("/eu", membro, 200).path("permissoes").toString()).contains("ALUNO_ALTERAR");
    }

    @Test
    void cadaConsultoriaContinuaVendoSoOQueESeu() throws Exception {
        var a = api.novoTreinador();
        var b = api.novoTreinador();
        String daA = api.post("/alunos", a, Map.of("nome", "Aluno Cache A"), 200).path("id").asString();
        String daB = api.post("/alunos", b, Map.of("nome", "Aluno Cache B"), 200).path("id").asString();
        for (int i = 0; i < 2; i++) { // a segunda volta sai do cache
            assertThat(api.get("/alunos?situacao=TODOS", a, 200).toString()).contains(daA).doesNotContain(daB);
            assertThat(api.get("/alunos?situacao=TODOS", b, 200).toString()).contains(daB).doesNotContain(daA);
            api.get("/alunos/" + daB, a, 404);
            api.get("/alunos/" + daA, b, 404);
        }
    }
}
