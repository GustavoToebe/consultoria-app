package br.com.treinos.api.conta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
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
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Janela do fim do teste ({@code POST /minha-conta/aviso-do-teste}, V472): uma vez por dia e por pessoa, em qualquer aparelho. */
@AutoConfigureMockMvc
class AvisoDoTesteIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/minha-conta/aviso-do-teste";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ContaLocalRepositorio contas;

    private ApiDeTeste api;
    private JsonNode admin;
    private String email;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        email = ApiDeTeste.emailUnico("admin");
        admin = api.cadastrarTreinador(email);
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    private UUID consultoriaDe(JsonNode quem) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                quem.path("usuario").path("id").asString());
    }

    private void direitos(JsonNode quem, String situacao, String plano, LocalDate vigenteAte) {
        contas.gravarDireitos(new DireitosLocais(consultoriaDe(quem), null, 1, situacao, true, null, vigenteAte, plano, plano,
                Map.of(), List.of("EQUIPE"), Instant.now()));
    }

    private boolean mostrar(JsonNode quem) throws Exception {
        return api.post(ROTA, quem, null, 200).path("mostrar").asBoolean();
    }

    /** Como se a última janela tivesse saído ontem (a virada da meia-noite de Brasília). */
    private void viraODia() {
        jdbc.update("update usuario set aviso_do_teste_em = ? where id = ?::uuid", hoje().minusDays(1),
                admin.path("usuario").path("id").asString());
    }

    @Test
    void soNosDoisUltimosDiasEUmaVezPorDiaEmQualquerAparelho() throws Exception {
        direitos(admin, "TRIAL", "TESTE", hoje().plusDays(2));
        assertThat(mostrar(admin)).isFalse();

        direitos(admin, "TRIAL", "TESTE", hoje().plusDays(1));
        assertThat(mostrar(admin)).isTrue();
        assertThat(mostrar(admin)).isFalse();
        JsonNode outroAparelho = api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);
        assertThat(mostrar(outroAparelho)).isFalse();

        viraODia();
        direitos(admin, "TRIAL", "TESTE", hoje());
        assertThat(mostrar(outroAparelho)).isTrue();
        assertThat(mostrar(admin)).isFalse();
    }

    @Test
    void foraDoTesteQueExpiraSozinhoNaoAbre() throws Exception {
        for (String[] caso : new String[][] {{"TRIAL", "PREMIUM"}, {"ATIVA", "TESTE"}, {"BLOQUEADA", "TESTE"}}) {
            direitos(admin, caso[0], caso[1], hoje());
            assertThat(mostrar(admin)).as(caso[0] + " " + caso[1]).isFalse();
        }
        direitos(admin, "TRIAL", "TESTE", hoje().minusDays(1));
        assertThat(mostrar(admin)).isFalse();
    }

    @Test
    void soOAdministradorECadaUmNaPropriaConsultoria() throws Exception {
        direitos(admin, "TRIAL", "TESTE", hoje());
        String perfil = api.post("/perfis", admin, Map.of("nome", "Financeiro fictício", "permissoes", Set.of("CONTA_LER")), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.post(ROTA, membro, null, 403);
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Aluno Fictício"));
        api.post(ROTA, aluno, null, 403);
        api.post(ROTA, null, null, 401);

        JsonNode outra = api.novoTreinador();
        direitos(outra, "ATIVA", "TESTE", hoje());
        assertThat(mostrar(outra)).isFalse();
        assertThat(mostrar(admin)).isTrue();
        // A marca é só de quem pediu.
        assertThat(jdbc.queryForObject("select count(*) from usuario where aviso_do_teste_em is not null and consultoria_id = ?",
                Long.class, consultoriaDe(admin))).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from usuario where aviso_do_teste_em is not null and consultoria_id = ?",
                Long.class, consultoriaDe(outra))).isZero();
    }
}
