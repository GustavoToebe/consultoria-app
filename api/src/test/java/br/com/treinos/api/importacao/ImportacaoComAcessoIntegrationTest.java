package br.com.treinos.api.importacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.LimiteDoTreinadorDeTeste;
import br.com.treinos.api.LimiteDoTreinadorDeTeste.Membro;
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
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Importação de alunos pela planilha libera o acesso pelo e-mail como o {@code POST /alunos} (D4): aluno novo, ativo e com
 * e-mail livre ganha o usuário sem senha e entra pelo código; e-mail que já é de outra conta salva o aluno sem acesso, com
 * aviso na linha. A importação não manda e-mail. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ImportacaoComAcessoIntegrationTest extends AbstractIntegrationTest {

    private static final Pattern CODIGO = Pattern.compile("Seu código: (\\d{6})");
    private static final String ASSUNTO_ENTRAR = "Seu código de acesso";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    @Test
    void emailNovoGanhaContaSemSenhaEEntraComCodigoSemEmailNaImportacao() throws Exception {
        String email = ApiDeTeste.emailUnico("imp-acesso");
        String csv = "nome;email;telefone\nAluna Importada Fictícia;" + email + ";45 98888-1234\n";

        JsonNode feito = importar(treinador, csv);
        assertThat(feito.path("novos").asInt()).isEqualTo(1);
        assertThat(feito.path("comErro").asInt()).isZero();
        assertThat(feito.path("avisos").size()).isZero();

        String alunoId = banco.queryForObject("select id::text from aluno where email = ?", String.class, email);
        assertThat(banco.queryForObject("select count(*) from usuario u join aluno a on a.usuario_id = u.id where a.id = ?::uuid"
                + " and u.aluno_id = a.id and u.senha_hash is null and u.ativo and u.papel = 'ALUNO'"
                + " and u.consultoria_id = a.consultoria_id", Integer.class, alunoId)).isEqualTo(1);
        // O telefone guardado no cadastro passa ao usuário, como no POST /alunos.
        assertThat(banco.queryForObject("select telefone_sem_acesso from aluno where id = ?::uuid", String.class, alunoId)).isNull();
        assertThat(api.get("/alunos/" + alunoId, treinador, 200).path("telefone").asString()).isEqualTo("(45) 98888-1234");
        assertThat(banco.queryForList("select resumo from auditoria where acao = 'ALUNO_ACESSO_LIBERADO' and entidade_id = ?::uuid",
                String.class, alunoId)).containsExactly("Liberou o acesso do aluno pelo e-mail do cadastro.");
        // A importação não manda nada: o único e-mail é o código que o aluno pede.
        assertThat(EmailDeTeste.para(email)).isEmpty();

        assertThat(api.post("/auth/otp/solicitar", null, Map.of("email", email), 202).path("aceito").asBoolean()).isTrue();
        String codigo = aguardarCodigo(email);
        JsonNode login = api.post("/auth/otp/verificar", null, Map.of("email", email, "codigo", codigo), 200);
        assertThat(login.path("usuario").path("papel").asString()).isEqualTo("ALUNO");
        assertThat(EmailDeTeste.para(email)).hasSize(1);
    }

    @Test
    void emailDeOutraContaSalvaSemAcessoComAvisoNaLinha() throws Exception {
        String doTreinador = treinador.path("usuario").path("email").asString();
        // V146: o e-mail é único por consultoria. O de um treinador de OUTRA consultoria fica livre aqui (o aluno ganha a conta dele
        // nesta consultoria) e nada lá muda. Antes da V146 essa linha também voltava em avisos, sem acesso.
        JsonNode outro = api.novoTreinador();
        String daOutra = outro.path("usuario").path("email").asString();
        String livre = ApiDeTeste.emailUnico("imp-livre");
        String csv = "nome;email\nEm Uso Fictício;" + doTreinador + "\nLivre Fictício;" + livre
                + "\nDe Outra Fictícia;" + daOutra + "\n";

        JsonNode feito = importar(treinador, csv);
        assertThat(feito.path("novos").asInt()).isEqualTo(3);
        assertThat(feito.path("comErro").asInt()).isZero();
        assertThat(feito.path("situacao").asString()).isEqualTo("CONCLUIDA");
        JsonNode avisos = feito.path("avisos");
        assertThat(avisos.size()).isEqualTo(1);
        assertThat(avisos.get(0).path("linha").asInt()).isEqualTo(2);
        assertThat(avisos.get(0).path("campo").asString()).isEqualTo("email");
        assertThat(avisos.get(0).path("motivo").asString()).isEqualTo(br.com.treinos.api.alunos.AcessoAutomaticoDoAluno.EMAIL_DE_OUTRA_CONTA);
        assertThat(feito.toString()).doesNotContain(doTreinador).doesNotContain(daOutra);

        UUID consultoria = UUID.fromString(banco.queryForObject("select consultoria_id::text from usuario where id = ?::uuid",
                String.class, treinador.path("usuario").path("id").asString()));
        // A ficha do e-mail do próprio treinador foi salva, sem acesso; o usuário dono do e-mail continua o mesmo.
        assertThat(banco.queryForObject("select count(*) from aluno where consultoria_id = ? and email = ? and usuario_id is null",
                Integer.class, consultoria, doTreinador)).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = lower(?)", Integer.class, doTreinador))
                .isEqualTo(1);
        // O e-mail da outra consultoria ganhou uma conta de aluno aqui; a de treinador de lá continua igual.
        for (String email : new String[] {livre, daOutra}) {
            assertThat(banco.queryForObject("select count(*) from aluno a join usuario u on u.id = a.usuario_id"
                    + " where a.email = ? and u.consultoria_id = a.consultoria_id and u.papel = 'ALUNO'", Integer.class, email)).isEqualTo(1);
        }
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = lower(?) and papel = 'TREINADOR' "
                + "and consultoria_id <> ?", Integer.class, daOutra, consultoria)).isEqualTo(1);
        // A outra consultoria não vê os alunos daqui.
        assertThat(api.get("/alunos", outro, 200).path("total").asInt()).isZero();
    }

    @Test
    void limiteDeAlunosContinuaValendoEALinhaDeForaNaoGanhaConta() throws Exception {
        LimiteDoTreinadorDeTeste lim = new LimiteDoTreinadorDeTeste(api, treinador, banco);
        Membro membro = lim.membro(Set.of("ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_CONVITE"));
        lim.limite(membro, 1);
        String dentro = ApiDeTeste.emailUnico("imp-dentro");
        String fora = ApiDeTeste.emailUnico("imp-fora");
        String csv = "nome;email\nDentro Fictício;" + dentro + "\nFora Fictício;" + fora + "\n";

        JsonNode feito = importar(membro.login(), csv);
        assertThat(feito.path("novos").asInt()).isEqualTo(1);
        assertThat(feito.path("comErro").asInt()).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = lower(?) and senha_hash is null",
                Integer.class, dentro)).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from aluno where email = ?", Integer.class, fora)).isZero();
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = lower(?)", Integer.class, fora)).isZero();
    }

    @Test
    void membroSemConviteImportaMasNinguemGanhaConta() throws Exception {
        Membro membro = new LimiteDoTreinadorDeTeste(api, treinador, banco).membro(); // ALUNO_LER e ALUNO_ALTERAR, sem ALUNO_CONVITE
        String email = ApiDeTeste.emailUnico("imp-semconvite");

        JsonNode feito = importar(membro.login(), "nome;email\nSem Convite Fictício;" + email + "\n");
        assertThat(feito.path("novos").asInt()).isEqualTo(1);
        assertThat(feito.path("avisos").size()).isZero();
        assertThat(banco.queryForObject("select count(*) from aluno where email = ? and usuario_id is null", Integer.class, email))
                .isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = lower(?)", Integer.class, email)).isZero();
    }

    /** Prévia e confirmação com chave por e-mail e "IGNORAR"; devolve o detalhe da confirmação. */
    private JsonNode importar(JsonNode login, String csv) throws Exception {
        String config = json.writeValueAsString(Map.of("aba", 0, "linhaDoCabecalho", 1, "chave", "email", "existentes", "IGNORAR",
                "mapeamento", csv.startsWith("nome;email;telefone") ? Map.of("nome", 0, "email", 1, "telefone", 2)
                        : Map.of("nome", 0, "email", 1)));
        String hash = enviar(login, "alunos/previa", csv, config, null).path("hash").asString();
        return enviar(login, "alunos", csv, config, hash);
    }

    private JsonNode enviar(JsonNode login, String caminho, String csv, String config, String hash) throws Exception {
        MockMultipartHttpServletRequestBuilder pedido = multipart("/importacoes/" + caminho)
                .file(new MockMultipartFile("arquivo", "alunos.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)))
                .file(new MockMultipartFile("configuracao", "config.json", "application/json", config.getBytes(StandardCharsets.UTF_8)))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header("X-Treinos-Cliente", "nativo");
        if (hash != null) {
            pedido.param("hash", hash);
        }
        return json.readTree(mvc.perform(pedido).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString(StandardCharsets.UTF_8));
    }

    private static String aguardarCodigo(String email) {
        await().atMost(Duration.ofSeconds(15)).until(() -> EmailDeTeste.para(email).stream()
                .anyMatch(m -> m.assunto().startsWith(ASSUNTO_ENTRAR)));
        Matcher m = CODIGO.matcher(EmailDeTeste.para(email).get(0).texto());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }
}
