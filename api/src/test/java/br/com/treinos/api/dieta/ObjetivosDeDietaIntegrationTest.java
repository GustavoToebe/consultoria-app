package br.com.treinos.api.dieta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /objetivos-de-dieta}: as sugestões do Objetivo no editor (22/12). O que importa é o isolamento: só
 * os da própria consultoria e, com a trava "só os próprios alunos", só os dos alunos de quem pede. Dados fictícios.
 */
@AutoConfigureMockMvc
class ObjetivosDeDietaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private void dieta(ApiDeTeste api, JsonNode treinador, String alunoId, String objetivo) throws Exception {
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-dieta", treinador, Map.of("titulo", "Dieta"), 200).get("plano");
        ConteudoDieta c = new ConteudoDieta(objetivo, null, null, List.of(), List.of(), null, List.of());
        api.put("/planos-dieta/" + plano.get("id").asString() + "/rascunho", treinador,
                ApiDeTeste.rascunho("Dieta", c, plano.get("versao").asLong()), 200);
    }

    private static List<String> textos(JsonNode lista) {
        return lista.valueStream().map(JsonNode::asString).toList();
    }

    private JsonNode membro(ApiDeTeste api, JsonNode admin, Set<String> permissoes, boolean trava) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil fictício " + trava + permissoes.size(), "permissoes", permissoes,
                "soAlunosProprios", trava), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void soOsDaConsultoriaOsMaisUsadosPrimeiroESemRepetir() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        JsonNode outra = api.novoTreinador();
        String aluno = api.criarAluno(treinador, "Aluno Fictício").toString();
        dieta(api, treinador, aluno, "Emagrecer fictício");
        dieta(api, treinador, aluno, "Ganhar massa fictícia");
        dieta(api, treinador, aluno, " ganhar massa fictícia ");
        dieta(api, treinador, aluno, null);
        dieta(api, treinador, aluno, "   ");
        dieta(api, outra, api.criarAluno(outra, "Aluno de Fora Fictício").toString(), "Objetivo de outra consultoria");

        List<String> meus = textos(api.get("/objetivos-de-dieta", treinador, 200));
        assertThat(meus).hasSize(2);
        assertThat(meus.get(0)).isEqualToIgnoringCase("Ganhar massa fictícia");
        assertThat(meus.get(1)).isEqualTo("Emagrecer fictício");
        assertThat(textos(api.get("/objetivos-de-dieta", outra, 200))).containsExactly("Objetivo de outra consultoria");
    }

    @Test
    void comATravaSoOsDosPropriosAlunosESemAPermissaoDeAlterarRecusa() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        JsonNode travado = membro(api, admin, Set.of("ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR"), true);
        String meu = api.post("/alunos", admin, Map.of("nome", "Aluno Próprio Fictício",
                "responsavelId", travado.at("/usuario/id").asString()), 200).get("id").asString();
        dieta(api, admin, meu, "Objetivo do aluno próprio");
        dieta(api, admin, api.criarAluno(admin, "Aluno Alheio Fictício").toString(), "Objetivo do aluno alheio");

        assertThat(textos(api.get("/objetivos-de-dieta", travado, 200))).containsExactly("Objetivo do aluno próprio");
        api.get("/objetivos-de-dieta", membro(api, admin, Set.of("ALUNO_LER", "DIETA_LER"), false), 403);
    }
}
