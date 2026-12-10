package br.com.treinos.api.equipe;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.integracao.IntegracaoRepositorio;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Pendência (a) da revisão de segurança de 10/12 (docs/planos/varias-contas-por-email-09-12.md): quem convida para a equipe não
 * recebe o código nem o link, só o e-mail convidado. Antes, o administrador da consultoria B aceitava o próprio convite com o
 * e-mail de um aluno da A e ficava com uma conta de treinador nesse e-mail (o dono perdia o cadastro público, a Central a tomava
 * pela dele e o nome da B aparecia na redefinição dele). Só dados fictícios.
 */
@AutoConfigureMockMvc
class ConviteDeEquipeSoPeloEmailIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;
    @Autowired
    private IntegracaoRepositorio integracao;

    @Test
    void alunoDeUmaConsultoriaSoViraTreinadorDaOutraAceitandoPeloLinkDoProprioEmail() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        String email = ApiDeTeste.emailUnico("aluno-convidado");
        JsonNode treinadorA = api.novoTreinador();
        String codigoDoAluno = api.post("/alunos/" + api.criarAluno(treinadorA, "Aluno Fictício") + "/convite", treinadorA, null, 200)
                .path("codigo").asString();
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigoDoAluno, "email", email, "senha", ApiDeTeste.SENHA), 200);

        JsonNode treinadorB = api.novoTreinador();
        String nomeDaB = treinadorB.path("marca").path("nome").asString();
        String perfil = api.get("/eu", treinadorB, 200).path("perfil").path("id").asString();
        // MockMvc direto: o ApiDeTeste completa a resposta com o código do e-mail capturado.
        JsonNode convite = api.ler(mvc.perform(post("/usuarios/convites").header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinadorB)).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nome", "Membro Fictício", "email", email, "perfilId", perfil))))
                .andExpect(status().isOk()).andReturn());

        // Quem convida não tem com que aceitar: nada de código nem link na resposta.
        assertThat(convite.has("codigo")).isFalse();
        assertThat(convite.has("link")).isFalse();
        assertThat(convite.path("emailEnviado").asBoolean()).isTrue();

        // Antes do aceite, o convite pendente não é conta: cadastro público, Central e redefinição seguem como se ele não existisse.
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ? and papel = 'TREINADOR'", Integer.class, email))
                .isZero();
        assertThat(integracao.treinadorPorEmail(email)).isEmpty();
        mvc.perform(post("/auth/esqueci-senha").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email)))).andExpect(status().isAccepted());
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream().anyMatch(m -> m.assunto().startsWith("Redefinição")));
        assertThat(EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith("Redefinição")).toList().getLast().texto())
                .doesNotContain(nomeDaB).doesNotContain("Treinador em");
        int cadastrosAntes = ApiDeTeste.mensagensDeCadastro(email).size();
        mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nomeConsultoria", "Consultoria Própria", "nome", "Aluno Fictício", "email", email))))
                .andExpect(status().isAccepted());
        ApiDeTeste.aguardarMensagemDeCadastro(email, cadastrosAntes);

        // O dono do e-mail aceita pelo link que recebeu: a conta de treinador nasce na B, ao lado da de aluno na A.
        String codigo = ApiDeTeste.codigoDoConviteDeEquipe(ApiDeTeste.mensagensDeConviteDeEquipe(email).getLast());
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", codigo, "senha", "senha-do-membro-456"), 200);
        assertThat(membro.path("usuario").path("papel").asString()).isEqualTo("TREINADOR");
        assertThat(integracao.treinadorPorEmail(email)).get().extracting(IntegracaoRepositorio.TreinadorExistente::consultoriaId)
                .isEqualTo(banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", java.util.UUID.class,
                        treinadorB.path("usuario").path("id").asString()));
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isEqualTo(2);
    }
}
