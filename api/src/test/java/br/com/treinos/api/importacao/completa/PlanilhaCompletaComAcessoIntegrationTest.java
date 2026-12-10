package br.com.treinos.api.importacao.completa;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.LimiteDoTreinadorDeTeste;
import br.com.treinos.api.alunos.AcessoAutomaticoDoAluno;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Planilha completa libera o acesso do aluno novo pelo e-mail como o {@code POST /alunos} e a importação de uma aba (D4), sem
 * mandar e-mail; e-mail de outra conta vira aviso na linha. O "Desfazer" apaga o aluno junto com a conta que a própria importação
 * criou e que nunca foi usada, e recusa ({@code COM_ACESSO}) a conta usada, tentada ou criada depois. Só dados fictícios; cada
 * teste usa e-mails únicos (o e-mail de login é único no banco inteiro).
 */
@AutoConfigureMockMvc
class PlanilhaCompletaComAcessoIntegrationTest extends AbstractIntegrationTest {

    private static final Pattern CODIGO = Pattern.compile("Seu código: (\\d{6})");
    private static final String ASSUNTO_ENTRAR = "Seu código de acesso";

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

    @Test
    void alunoNovoGanhaAcessoSemEmailNaImportacao() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-acesso");

        JsonNode feito = confirmar(treinador, planilha(email, null));
        assertThat(feito.path("avisos").size()).isZero();
        UUID aluno = alunoPorEmail(email);
        assertThat(jdbc.queryForObject("select count(*) from usuario u join aluno a on a.usuario_id = u.id where a.id = ?"
                + " and u.aluno_id = a.id and u.senha_hash is null and u.ativo and u.papel = 'ALUNO'"
                + " and u.consultoria_id = a.consultoria_id", Integer.class, aluno)).isOne();
        assertThat(jdbc.queryForList("select resumo from auditoria where acao = 'ALUNO_ACESSO_LIBERADO' and entidade_id = ?",
                String.class, aluno)).containsExactly("Liberou o acesso do aluno pelo e-mail do cadastro.");
        // Ligar o usuário regrava o aluno uma vez, na mesma transação: o "Desfazer" conta com isso.
        assertThat(jdbc.queryForObject("select versao from aluno where id = ?", Long.class, aluno)).isOne();
        // O aluno sem e-mail fica sem acesso, sem aviso.
        assertThat(jdbc.queryForObject("select count(*) from aluno where importacao_id = ?::uuid and usuario_id is null",
                Integer.class, feito.path("importacaoId").asString())).isOne();
        assertThat(EmailDeTeste.para(email)).isEmpty();
    }

    @Test
    void emailDeOutraContaSalvaSemAcessoComAvisoNaLinha() throws Exception {
        String doTreinador = treinador.path("usuario").path("email").asString();
        JsonNode outro = api.novoTreinador();
        String daOutra = outro.path("usuario").path("email").asString();

        JsonNode feito = confirmar(treinador, planilha(doTreinador, daOutra));
        // V146: o e-mail é único por consultoria. Só o da própria consultoria (o do treinador) volta em avisos; o de outra
        // consultoria ganha a conta de aluno aqui (antes da V146 também voltava em avisos, sem acesso).
        JsonNode avisos = feito.path("avisos");
        assertThat(avisos.size()).isEqualTo(1);
        assertThat(avisos.get(0).path("linha").asInt()).isEqualTo(2);
        assertThat(avisos.get(0).path("campo").asString()).isEqualTo("email");
        assertThat(avisos.get(0).path("motivo").asString()).isEqualTo(AcessoAutomaticoDoAluno.EMAIL_DE_OUTRA_CONTA);
        assertThat(feito.toString()).doesNotContain(doTreinador).doesNotContain(daOutra);
        String id = feito.path("importacaoId").asString();
        assertThat(jdbc.queryForObject("select count(*) from aluno where importacao_id = ?::uuid and usuario_id is null",
                Integer.class, id)).isEqualTo(1);
        assertThat(usuarioDoAluno(alunoPorEmail(daOutra))).isNotNull();
        assertThat(jdbc.queryForObject("select count(*) from usuario where lower(email) = lower(?) and papel = 'TREINADOR'",
                Integer.class, daOutra)).isOne();
    }

    @Test
    void desfazerLogoDepoisApagaAlunoEUsuario() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-desfaz");
        String id = confirmar(treinador, planilha(email, null)).path("importacaoId").asString();
        UUID usuario = usuarioDoAluno(alunoPorEmail(email));
        assertThat(usuario).isNotNull();

        JsonNode d = desfazer(treinador, id, 200);
        assertThat(parte(d, "ALUNO").path("apagados").asInt()).isEqualTo(2);
        assertThat(d.path("ficaram").size()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from aluno where importacao_id = ?::uuid", Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuario)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'IMPORTACAO_DESFEITA' and entidade_id = ?::uuid",
                Integer.class, id)).isOne();
    }

    @Test
    void semAlunoConviteOAlunoComContaFicaESemContaSai() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-semconvite");
        String id = confirmar(treinador, planilha(email, null)).path("importacaoId").asString();
        UUID aluno = alunoPorEmail(email);
        UUID usuario = usuarioDoAluno(aluno);
        JsonNode membro = membroCom(Set.of("ALUNO_LER", "ALUNO_ALTERAR"));

        JsonNode d = desfazer(membro, id, 200);
        JsonNode alunos = parte(d, "ALUNO");
        assertThat(alunos.path("apagados").asInt()).isOne(); // só o aluno sem conta: nada de acesso para mexer
        assertThat(alunos.path("motivos").path("SEM_PERMISSAO").asInt()).isOne();
        assertThat(d.path("ficaram").get(0).path("id").asString()).isEqualTo(aluno.toString());
        assertThat(d.path("ficaram").get(0).path("motivo").asString()).isEqualTo("SEM_PERMISSAO");
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ?", Integer.class, aluno)).isOne();
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuario)).isOne();
        assertThat(jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, aluno)).isEqualTo(usuario);
    }

    @Test
    void comAlunoConviteOMembroApagaAlunoEConta() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-comconvite");
        String id = confirmar(treinador, planilha(email, null)).path("importacaoId").asString();
        UUID usuario = usuarioDoAluno(alunoPorEmail(email));
        JsonNode membro = membroCom(Set.of("ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_CONVITE"));

        JsonNode d = desfazer(membro, id, 200);
        assertThat(parte(d, "ALUNO").path("apagados").asInt()).isEqualTo(2);
        assertThat(d.path("ficaram").size()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuario)).isZero();
    }

    private JsonNode membroCom(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil fictício " + UUID.randomUUID(),
                "permissoes", permissoes), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(),
                "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void desfazerDepoisDoPrimeiroLoginRecusaAqueleAluno() throws Exception {
        String entrou = ApiDeTeste.emailUnico("pc-entrou");
        String nunca = ApiDeTeste.emailUnico("pc-nunca");
        String id = confirmar(treinador, planilha(entrou, nunca)).path("importacaoId").asString();
        UUID alunoQueEntrou = alunoPorEmail(entrou);
        UUID usuarioQueEntrou = usuarioDoAluno(alunoQueEntrou);
        UUID usuarioQueNunca = usuarioDoAluno(alunoPorEmail(nunca));
        api.post("/auth/otp/solicitar", null, Map.of("email", entrou), 202);
        api.post("/auth/otp/verificar", null, Map.of("email", entrou, "codigo", aguardarCodigo(entrou)), 200);

        JsonNode d = desfazer(treinador, id, 200);
        JsonNode alunos = parte(d, "ALUNO");
        assertThat(alunos.path("apagados").asInt()).isOne(); // os dois alunos da planilha: só o que nunca entrou sai
        assertThat(alunos.path("motivos").path("COM_ACESSO").asInt()).isOne();
        assertThat(d.path("ficaram").get(0).path("id").asString()).isEqualTo(alunoQueEntrou.toString());
        assertThat(d.path("ficaram").get(0).path("motivo").asString()).isEqualTo("COM_ACESSO");
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuarioQueEntrou)).isOne();
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuarioQueNunca)).isZero();
    }

    @Test
    void desfazerRecusaContaComCodigoPedidoMasNaoUsado() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-pediu");
        String id = confirmar(treinador, planilha(email, null)).path("importacaoId").asString();
        UUID aluno = alunoPorEmail(email);
        api.post("/auth/otp/solicitar", null, Map.of("email", email), 202);
        aguardarCodigo(email);

        JsonNode alunos = parte(desfazer(treinador, id, 200), "ALUNO");
        assertThat(alunos.path("apagados").asInt()).isOne();
        assertThat(alunos.path("motivos").path("COM_ACESSO").asInt()).isOne();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ? and usuario_id is not null", Integer.class, aluno))
                .isOne();
    }

    @Test
    void desfazerRecusaContaCriadaDepoisDaImportacao() throws Exception {
        // Quem importa não tem ALUNO_CONVITE: o aluno entra sem acesso, e o treinador o libera depois, ao salvar a ficha.
        LimiteDoTreinadorDeTeste.Membro membro = new LimiteDoTreinadorDeTeste(api, treinador, jdbc).membro();
        String email = ApiDeTeste.emailUnico("pc-depois");
        String id = confirmar(membro.login(), planilha(email, null)).path("importacaoId").asString();
        UUID aluno = alunoPorEmail(email);
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ? and usuario_id is null", Integer.class, aluno)).isOne();
        JsonNode ficha = api.get("/alunos/" + aluno, treinador, 200);
        api.put("/alunos/" + aluno, treinador, Map.of("nome", ficha.path("nome").asString(), "email", email,
                "versao", ficha.path("versao").asLong()), 200);
        UUID usuario = usuarioDoAluno(aluno);

        JsonNode alunos = parte(desfazer(treinador, id, 200), "ALUNO");
        assertThat(alunos.path("motivos").path("COM_ACESSO").asInt()).isOne();
        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ?", Integer.class, usuario)).isOne();
    }

    @Test
    void outraConsultoriaNaoVeNemApagaAConta() throws Exception {
        String email = ApiDeTeste.emailUnico("pc-isola");
        String id = confirmar(treinador, planilha(email, null)).path("importacaoId").asString();
        UUID aluno = alunoPorEmail(email);
        UUID usuario = usuarioDoAluno(aluno);

        JsonNode outro = api.novoTreinador();
        desfazer(outro, id, 404);
        api.get("/alunos/" + aluno, outro, 404);
        // A outra consultoria importa o mesmo e-mail: desde a V146 o aluno dela ganha a própria conta (o e-mail é único por
        // consultoria), sem aviso; desfazer lá não toca na conta daqui.
        JsonNode delaFeito = confirmar(outro, planilha(email, null));
        assertThat(delaFeito.path("avisos").size()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from usuario where lower(email) = lower(?)", Integer.class, email)).isEqualTo(2);
        desfazer(outro, delaFeito.path("importacaoId").asString(), 200);

        assertThat(jdbc.queryForObject("select count(*) from usuario where id = ? and aluno_id = ?", Integer.class, usuario, aluno))
                .isOne();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ? and usuario_id = ?", Integer.class, aluno, usuario))
                .isOne();
    }

    // ------------------------------------------------------------------------------------------------- apoio

    /** Só a aba de alunos: linha 2 com {@code email1}, linha 3 com {@code email2} (ou sem e-mail). */
    private static byte[] planilha(String email1, String email2) {
        Map<String, List<List<Object>>> abas = new LinkedHashMap<>();
        List<List<Object>> linhas = new ArrayList<>();
        linhas.add(PlanilhaDeTeste.CAB_ALUNOS);
        linhas.add(PlanilhaDeTeste.linha("AL1", "Aluna Fictícia " + UUID.randomUUID(), email1, null, null, null, null, "Ativo", null));
        linhas.add(PlanilhaDeTeste.linha("AL2", "Aluno Fictício " + UUID.randomUUID(), email2, null, null, null, null, "Ativo", null));
        abas.put("Alunos", linhas);
        return PlanilhaDeTeste.xlsx(abas);
    }

    private JsonNode confirmar(JsonNode login, byte[] planilha) throws Exception {
        String hash = enviar(planilha, login, "previa", null).path("hash").asString();
        return enviar(planilha, login, "confirmar", hash);
    }

    private JsonNode enviar(byte[] planilha, JsonNode login, String acao, String hash) throws Exception {
        MockMultipartHttpServletRequestBuilder pedido = multipart("/importacoes/planilha-completa/" + acao)
                .file(new MockMultipartFile("arquivo", "planilha.xlsx", "application/octet-stream", planilha));
        if (hash != null) {
            pedido.param("hash", hash);
        }
        pedido.header("X-Treinos-Cliente", "nativo");
        pedido.header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login));
        return json.readTree(mvc.perform(pedido).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode desfazer(JsonNode login, String id, int esperado) throws Exception {
        String texto = mvc.perform(post("/importacoes/" + id + "/desfazer").header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    private static JsonNode parte(JsonNode desfeita, String tipo) {
        for (JsonNode p : desfeita.path("partes")) {
            if (tipo.equals(p.path("tipo").asString())) {
                return p;
            }
        }
        throw new AssertionError("Parte ausente: " + tipo);
    }

    private UUID alunoPorEmail(String email) {
        return jdbc.queryForObject("select id from aluno where email = ?", UUID.class, email);
    }

    private UUID usuarioDoAluno(UUID aluno) {
        return jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, aluno);
    }

    private static String aguardarCodigo(String email) {
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream()
                .anyMatch(m -> m.assunto().startsWith(ASSUNTO_ENTRAR)));
        Matcher m = CODIGO.matcher(EmailDeTeste.para(email).get(0).texto());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }
}
