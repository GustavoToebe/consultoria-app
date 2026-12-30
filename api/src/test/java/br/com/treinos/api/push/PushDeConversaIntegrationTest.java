package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conversas.ConversasDaFila;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/** O push de mensagem nova: texto fixo, sem nome, telefone nem conteúdo, e só para quem vê a conversa. */
@AutoConfigureMockMvc
class PushDeConversaIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();
    private static final String SEGREDO = "Texto ficticio que nao vai no push";
    private static final String NOME = "Contato Sentinela Pc1";

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ConversasDaFila fila;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private String numero;
    private String token;

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        String usuario = admin.path("usuario").path("id").asString();
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuario);
        token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/eu/push-token", admin, Map.of("token", token, "plataforma", "ANDROID"), 204);
        numero = "9" + ThreadLocalRandom.current().nextLong(1_000_000_000L, 9_999_999_999L);
        jdbc.update("insert into whatsapp_conversas_conexao (id, consultoria_id, usuario_id, phone_number_id, waba_id, "
                + "token_cifrado, conectada_em) values (?, ?, ?::uuid, ?, ?, 'v1:conversas:AAAA:AAAA', now() - interval '1 minute')",
                UUID.randomUUID(), consultoria, usuario, numero, numero);
    }

    @Test
    void avisaODonoSemNomeTelefoneNemConteudo() throws Exception {
        String de = "554598" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
        receber(de);
        fila.rodar();

        assertThat(doDono()).singleElement().satisfies(corpo -> assertThat(corpo).contains("Nova mensagem")
                .doesNotContain(SEGREDO).doesNotContain(NOME).doesNotContain(de.substring(4)));
    }

    @Test
    void conversaEscondidaNaoAvisaMais() throws Exception {
        String de = "554598" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
        receber(de);
        fila.rodar();
        String conversa = jdbc.queryForObject("select id::text from whatsapp_conversa where consultoria_id = ?", String.class, consultoria);
        api.put("/whatsapp/conversas/" + conversa + "/lida", admin, Map.of(), 204);
        receber(de);
        fila.rodar();
        // Lida, a próxima avisa de novo: o silêncio de depois é do esconder.
        assertThat(doDono()).hasSize(2);
        api.put("/whatsapp/conversas/" + conversa + "/lida", admin, Map.of(), 204);
        api.post("/whatsapp/conversas/" + conversa + "/esconder", admin, null, 204);
        EXPO.zerar();

        receber(de);
        fila.rodar();

        assertThat(doDono()).isEmpty();
    }

    /** Conversa de aluno de outra pessoa: o dono com a trava "só os próprios alunos" não a vê, então não é avisado. */
    @Test
    void donoQueNaoVeAConversaNaoEAvisado() throws Exception {
        String telefone = String.format("(45) 98%03d-%04d", ThreadLocalRandom.current().nextInt(1000),
                ThreadLocalRandom.current().nextInt(10_000));
        UUID aluno = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício " + UUID.randomUUID(),
                "telefone", telefone), 200).path("id").asString());
        JsonNode colega = membro(Set.of("ALUNO_LER"), false);
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", colega.path("usuario").path("id").asString(), aluno);
        String perfil = perfil(Set.of("ALUNO_LER", "WHATSAPP_CONVERSAS_VER"), true);
        jdbc.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", perfil, admin.path("usuario").path("id").asString());

        receber("55" + telefone.replaceAll("\\D", ""));
        fila.rodar();

        assertThat(jdbc.queryForObject("select count(*) from whatsapp_conversa where consultoria_id = ? and aluno_id = ?",
                Integer.class, consultoria, aluno)).isEqualTo(1);
        assertThat(doDono()).isEmpty();
    }

    private List<String> doDono() {
        return EXPO.chamadas().stream().map(ExpoFalso.Chamada::corpo).filter(c -> c.contains(token)).toList();
    }

    private String perfil(Set<String> permissoes, boolean soProprios) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200).path("id").asString();
    }

    private JsonNode membro(Set<String> permissoes, boolean soProprios) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil(permissoes, soProprios)), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** O webhook como a Meta o chama, assinado com o app secret do {@code application-test.yml}. */
    private void receber(String de) throws Exception {
        Map<String, Object> valor = Map.of("metadata", Map.of("phone_number_id", numero),
                "contacts", List.of(Map.of("wa_id", de, "profile", Map.of("name", NOME))),
                "messages", List.of(Map.of("from", de, "id", "wamid." + UUID.randomUUID(), "type", "text",
                        "timestamp", String.valueOf(Instant.now().getEpochSecond()), "text", Map.of("body", SEGREDO))));
        byte[] corpo = json.writeValueAsBytes(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", "messages", "value", valor))))));
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("segredo-do-app-so-de-teste".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        mvc.perform(MockMvcRequestBuilders.post("/publico/whatsapp/meta")
                        .header("X-Hub-Signature-256", "sha256=" + HexFormat.of().formatHex(mac.doFinal(corpo))).content(corpo))
                .andExpect(r -> assertThat(r.getResponse().getStatus()).isEqualTo(200));
    }
}
