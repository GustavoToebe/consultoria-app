package br.com.treinos.api.alunos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Aluno ativo com e-mail livre ganha, ao ser criado ou editado, um usuário sem senha (entra pelo código do e-mail); o convite
 * vira o caminho de contingência dessa conta. Só dados fictícios.
 */
@AutoConfigureMockMvc
class AlunoSemSenhaIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private JsonNode criar(String nome, String email) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        if (email != null) {
            corpo.put("email", email);
        }
        return api.post("/alunos", treinador, corpo, 200);
    }

    private int usuariosDoAluno(String alunoId) {
        return banco.queryForObject("select count(*) from usuario where aluno_id = ?::uuid", Integer.class, alunoId);
    }

    private JsonNode loginPorSenha(String email, String senha, int esperado) throws Exception {
        var r = mvc.perform(post("/auth/login").header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                .content(api.corpoLogin(email, senha))).andExpect(status().is(esperado)).andReturn();
        return api.ler(r);
    }

    @Test
    void criarComEmailProvisionaContaSemSenhaEMarcaNaFicha() throws Exception {
        String email = ApiDeTeste.emailUnico("semsenha");
        JsonNode aluno = criar("Aluno Sem Senha", email);
        String id = aluno.path("id").asString();

        assertThat(aluno.path("temAcesso").asBoolean()).isTrue();
        assertThat(aluno.path("temSenhaDefinida").asBoolean(true)).isFalse();
        assertThat(usuariosDoAluno(id)).isEqualTo(1);
        assertThat(banco.queryForObject("select senha_hash is null and ativo and not trocar_senha from usuario where aluno_id = ?::uuid",
                Boolean.class, id)).isTrue();
        loginPorSenha(email, ApiDeTeste.SENHA, 401);
        // Auditoria com resumo fixo, sem o e-mail.
        assertThat(banco.queryForList("select resumo from auditoria where acao = 'ALUNO_ACESSO_LIBERADO' and entidade = 'ALUNO'"
                + " and entidade_id = ?::uuid", String.class, id)).containsExactly("Liberou o acesso do aluno pelo e-mail do cadastro.");
    }

    @Test
    void membroSemConvitePodeCadastrarMasNaoLiberaAcessoPeloEmail() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Só altera cadastro fictício",
                "permissoes", java.util.Set.of("ALUNO_LER", "ALUNO_ALTERAR")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        // Criar com e-mail: salva sem acesso e sem erro.
        String email = ApiDeTeste.emailUnico("semconvite");
        JsonNode criado = api.post("/alunos", membro, Map.of("nome", "Aluno Do Membro", "email", email), 200);
        String id = criado.path("id").asString();
        assertThat(criado.path("temAcesso").asBoolean(true)).isFalse();
        assertThat(usuariosDoAluno(id)).isZero();

        // Alterar o e-mail do cadastro também não cria conta (não dá para entrar como o aluno por código).
        JsonNode outro = api.post("/alunos", membro, Map.of("nome", "Outro Aluno Do Membro"), 200);
        String outroId = outro.path("id").asString();
        String novoEmail = ApiDeTeste.emailUnico("trocado");
        Map<String, Object> edicao = new LinkedHashMap<>();
        edicao.put("nome", "Outro Aluno Do Membro");
        edicao.put("email", novoEmail);
        edicao.put("versao", outro.path("versao").asLong());
        assertThat(api.put("/alunos/" + outroId, membro, edicao, 200).path("temAcesso").asBoolean(true)).isFalse();
        assertThat(usuariosDoAluno(outroId)).isZero();
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) in (?, ?)", Integer.class, email, novoEmail)).isZero();
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'ALUNO_ACESSO_LIBERADO' and entidade_id in (?::uuid, ?::uuid)",
                Integer.class, id, outroId)).isZero();

        // Quem tem ALUNO_CONVITE libera depois: a edição do treinador (admin) cria a conta.
        JsonNode detalhe = api.get("/alunos/" + id, treinador, 200);
        Map<String, Object> reedicao = new LinkedHashMap<>();
        reedicao.put("nome", "Aluno Do Membro");
        reedicao.put("email", email);
        reedicao.put("versao", detalhe.path("versao").asLong());
        assertThat(api.put("/alunos/" + id, treinador, reedicao, 200).path("temAcesso").asBoolean()).isTrue();
        assertThat(usuariosDoAluno(id)).isEqualTo(1);
    }

    @Test
    void semEmailOuInativoOuEmailDeOutraContaNaoProvisiona() throws Exception {
        String semEmail = criar("Aluno Sem Email", null).path("id").asString();
        assertThat(usuariosDoAluno(semEmail)).isZero();

        String doTreinador = treinador.path("usuario").path("email").asString();
        JsonNode emUso = criar("Aluno Email Em Uso", doTreinador);
        assertThat(emUso.path("temAcesso").asBoolean(true)).isFalse();
        assertThat(usuariosDoAluno(emUso.path("id").asString())).isZero();

        String comEmail = ApiDeTeste.emailUnico("dois");
        String primeiro = criar("Primeiro Dono", comEmail).path("id").asString();
        JsonNode segundo = criar("Segundo Mesmo Email", comEmail);
        assertThat(usuariosDoAluno(primeiro)).isEqualTo(1);
        assertThat(usuariosDoAluno(segundo.path("id").asString())).isZero();
    }

    @Test
    void editarParaAdicionarEmailProvisionaMasAlunoInativoNao() throws Exception {
        JsonNode aluno = criar("Aluno Ganha Email", null);
        String id = aluno.path("id").asString();
        String email = ApiDeTeste.emailUnico("depois");
        Map<String, Object> edicao = new LinkedHashMap<>();
        edicao.put("nome", "Aluno Ganha Email");
        edicao.put("email", email);
        edicao.put("versao", aluno.path("versao").asLong());
        JsonNode editado = api.put("/alunos/" + id, treinador, edicao, 200);
        assertThat(editado.path("temAcesso").asBoolean()).isTrue();
        assertThat(usuariosDoAluno(id)).isEqualTo(1);

        JsonNode inativo = criar("Aluno Inativo", null);
        String idInativo = inativo.path("id").asString();
        api.patch("/alunos/" + idInativo + "/situacao", treinador, Map.of("ativo", false), 200);
        JsonNode detalhe = api.get("/alunos/" + idInativo, treinador, 200);
        Map<String, Object> outra = new LinkedHashMap<>();
        outra.put("nome", "Aluno Inativo");
        outra.put("email", ApiDeTeste.emailUnico("inativo"));
        outra.put("versao", detalhe.path("versao").asLong());
        api.put("/alunos/" + idInativo, treinador, outra, 200);
        assertThat(usuariosDoAluno(idInativo)).isZero();
    }

    @Test
    void editarAFichaDepoisDoConviteNaoMataOLinkJaEnviado() throws Exception {
        // Hotfix 10/12: o treinador gera o convite, envia o link e depois edita a ficha (ou cadastra o e-mail); a liberação pelo
        // e-mail apagava o convite e o aluno recebia "inválido ou expirado" horas depois, com 7 dias de validade na tela.
        JsonNode aluno = criar("Aluno Link Enviado", null);
        String id = aluno.path("id").asString();
        String codigo = api.post("/alunos/" + id + "/convite", treinador, null, 200).path("codigo").asString();
        Map<String, Object> edicao = new LinkedHashMap<>();
        edicao.put("nome", "Aluno Link Enviado");
        String email = ApiDeTeste.emailUnico("depois-do-convite");
        edicao.put("email", email);
        edicao.put("versao", api.get("/alunos/" + id, treinador, 200).path("versao").asLong());
        assertThat(api.put("/alunos/" + id, treinador, edicao, 200).path("temAcesso").asBoolean()).isTrue();

        api.post("/publico/convites/consultar", null, Map.of("codigo", codigo), 200);
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", email, "senha", ApiDeTeste.SENHA), 200);
        assertThat(usuariosDoAluno(id)).isEqualTo(1);
        loginPorSenha(email, ApiDeTeste.SENHA, 200);
    }

    @Test
    void conviteDaContaSemSenhaDefinePrimeiraSenhaETrocaOEmailDeLoginSeForOutro() throws Exception {
        String email = ApiDeTeste.emailUnico("convite");
        String id = criar("Aluno Convite", email).path("id").asString();
        String usuarioAntes = banco.queryForObject("select id::text from usuario where aluno_id = ?::uuid", String.class, id);

        // Conta sem senha ainda pode receber convite (a contingência de quem não recebe o código).
        String codigo = api.post("/alunos/" + id + "/convite", treinador, null, 200).path("codigo").asString();
        JsonNode login = api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", email, "senha", ApiDeTeste.SENHA), 200);

        assertThat(login.path("usuario").path("id").asString()).as("o mesmo usuário, sem criar outro").isEqualTo(usuarioAntes);
        assertThat(usuariosDoAluno(id)).isEqualTo(1);
        assertThat(loginPorSenha(email, ApiDeTeste.SENHA, 200).path("accessToken").asString()).isNotBlank();
        assertThat(api.get("/alunos/" + id, treinador, 200).path("temSenhaDefinida").asBoolean()).isTrue();
        // Com senha, convite novo não faz sentido.
        assertThat(api.post("/alunos/" + id + "/convite", treinador, null, 409).path("codigo").asString()).isEqualTo("ALUNO_COM_ACESSO");

        String outroEmail = ApiDeTeste.emailUnico("outro-login");
        String id2 = criar("Aluno Convite Outro Email", ApiDeTeste.emailUnico("cadastro")).path("id").asString();
        String codigo2 = api.post("/alunos/" + id2 + "/convite", treinador, null, 200).path("codigo").asString();
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo2, "email", outroEmail, "senha", ApiDeTeste.SENHA), 200);
        assertThat(usuariosDoAluno(id2)).isEqualTo(1);
        loginPorSenha(outroEmail, ApiDeTeste.SENHA, 200);
    }

    @Test
    void conviteNaoTomaOEmailDeOutraConta() throws Exception {
        String id = criar("Aluno Convite Em Uso", ApiDeTeste.emailUnico("proprio")).path("id").asString();
        String doTreinador = treinador.path("usuario").path("email").asString();
        String codigo = api.post("/alunos/" + id + "/convite", treinador, null, 200).path("codigo").asString();
        assertThat(api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", doTreinador, "senha", ApiDeTeste.SENHA), 409)
                .path("codigo").asString()).isEqualTo("EMAIL_EM_USO");
        // O convite continua valendo para o e-mail certo.
        api.post("/publico/convites/aceitar", null, Map.of("codigo", codigo, "email", ApiDeTeste.emailUnico("certo"), "senha", ApiDeTeste.SENHA), 200);
    }
}
