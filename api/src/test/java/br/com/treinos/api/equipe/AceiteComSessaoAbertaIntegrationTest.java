package br.com.treinos.api.equipe;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.auditoria.AuditoriaGravacao;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;

/**
 * Rota pública chamada de um navegador que já tem sessão aberta (o app manda o Bearer guardado): o aceite de convite e o login
 * valem por si, não herdam a identidade nem a consultoria dessa sessão. Antes, o aceite do convite de equipe dava 500 na
 * auditoria ("Autor da ação fora da consultoria") e o login de outra conta era registrado em nome da sessão antiga.
 * Classe própria por causa do {@code @MockitoSpyBean} (muda o contexto de teste). Só dados fictícios.
 */
@AutoConfigureMockMvc
class AceiteComSessaoAbertaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @MockitoSpyBean private AuditoriaGravacao gravacao;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        reset(gravacao);
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void aceiteDeConviteDeEquipeComSessaoDeOutraConsultoriaRegistraOMembroNovo() throws Exception {
        JsonNode outraConsultoria = api.novoTreinador();
        long daOutraAntes = eventosDe(id(outraConsultoria));
        JsonNode convite = convidar(ApiDeTeste.emailUnico("membro"));

        JsonNode membro = aceitarEquipe(convite, outraConsultoria, 200);

        assertThat(api.get("/eu", membro, 200).path("usuario").path("id").asString()).isEqualTo(id(membro));
        assertThat(autores(consultoriaDe(admin), "CONVITE_EQUIPE_ACEITO")).containsExactly(id(membro));
        assertThat(autores(consultoriaDe(admin), "LOGIN_SUCESSO")).contains(id(membro));
        assertThat(eventosDe(id(outraConsultoria))).isEqualTo(daOutraAntes);
        aceitarEquipe(convite, null, 404); // uso único continua valendo
    }

    @Test
    void aceiteDeConviteDeEquipeComSessaoDeOutroUsuarioDaMesmaConsultoriaRegistraOMembroNovo() throws Exception {
        JsonNode convite = convidar(ApiDeTeste.emailUnico("membro"));
        long doAdminAntes = eventosDe(id(admin));
        JsonNode membro = aceitarEquipe(convite, admin, 200);

        assertThat(autores(consultoriaDe(admin), "CONVITE_EQUIPE_ACEITO")).containsExactly(id(membro));
        assertThat(eventosDe(id(admin))).isEqualTo(doAdminAntes);
    }

    @Test
    void aceiteDeConviteDeAlunoComSessaoDeOutraConsultoriaRegistraOAluno() throws Exception {
        JsonNode outraConsultoria = api.novoTreinador();
        long daOutraAntes = eventosDe(id(outraConsultoria));
        UUID alunoId = api.criarAluno(admin, "Aluno Fictício");
        String codigo = api.post("/alunos/" + alunoId + "/convite", admin, null, 200).get("codigo").asString();

        JsonNode aluno = api.post("/publico/convites/aceitar", outraConsultoria,
                Map.of("codigo", codigo, "email", ApiDeTeste.emailUnico("aluno"), "senha", ApiDeTeste.SENHA), 200);

        assertThat(api.get("/eu", aluno, 200).path("usuario").path("id").asString()).isEqualTo(id(aluno));
        assertThat(autores(consultoriaDe(admin), "LOGIN_SUCESSO")).contains(id(aluno));
        assertThat(eventosDe(id(outraConsultoria))).isEqualTo(daOutraAntes);
    }

    @Test
    void loginComSessaoDeOutraConsultoriaRegistraQuemEntrou() throws Exception {
        JsonNode outraConsultoria = api.novoTreinador();
        long daOutraAntes = eventosDe(id(outraConsultoria));
        String email = admin.path("usuario").path("email").asString();

        JsonNode entrou = api.post("/auth/login", outraConsultoria, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);

        assertThat(id(entrou)).isEqualTo(id(admin));
        assertThat(eventosDe(id(outraConsultoria))).isEqualTo(daOutraAntes);
        assertThat(banco.queryForObject("select count(*) from auditoria where consultoria_id <> ? and usuario_id = ?::uuid",
                Long.class, consultoriaDe(outraConsultoria), id(outraConsultoria))).isZero();
    }

    @Test
    void falhaDaAuditoriaNoAceiteDesfazTudoEOConviteContinuaUsavel() throws Exception {
        String email = ApiDeTeste.emailUnico("membro");
        JsonNode convite = convidar(email);
        doThrow(new IllegalStateException("Falha fictícia da auditoria.")).when(gravacao)
                .gravar(any(), any(), eq("CONVITE_EQUIPE_ACEITO"), any(), any(), any(), any(), any());

        aceitarEquipe(convite, null, 500);

        assertThat(banco.queryForObject("select count(*) from usuario where email = ?", Long.class, email)).isZero();
        assertThat(banco.queryForObject("select count(*) from usuario_convite where codigo_hash = ? and usado_em is null",
                Long.class, OpaqueTokenGenerator.hash(convite.path("codigo").asString()))).isEqualTo(1L);
        reset(gravacao);
        JsonNode membro = aceitarEquipe(convite, null, 200);
        assertThat(autores(consultoriaDe(admin), "CONVITE_EQUIPE_ACEITO")).containsExactly(id(membro));
    }

    private JsonNode convidar(String email) throws Exception {
        String perfil = null;
        for (JsonNode p : api.get("/perfis", admin, 200)) {
            if (p.path("nome").asString().equals("Assistente")) {
                perfil = p.path("id").asString();
            }
        }
        return api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício", "email", email, "perfilId", perfil), 200);
    }

    private JsonNode aceitarEquipe(JsonNode convite, JsonNode sessaoAberta, int status) throws Exception {
        return api.post("/publico/convites-equipe/aceitar", sessaoAberta,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), status);
    }

    private static String id(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, id(login));
    }

    private List<String> autores(UUID consultoria, String acao) {
        return banco.queryForList("select usuario_id::text from auditoria where consultoria_id = ? and acao = ?", String.class,
                consultoria, acao);
    }

    private long eventosDe(String usuarioId) {
        return banco.queryForObject("select count(*) from auditoria where usuario_id = ?::uuid", Long.class, usuarioId);
    }
}
