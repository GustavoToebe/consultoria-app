package br.com.treinos.api.integracao;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Avisos do fim do teste ao administrador (PR 3): relógio fixo (a rodada recebe o dia), provedor de e-mail e Expo de mentira. A rotina
 * percorre o banco compartilhado, então cada teste usa o seu próprio dia e só afirma sobre o que criou.
 */
@AutoConfigureMockMvc
class AvisosDoTesteIntegrationTest extends AbstractIntegrationTest {

    private static final List<String> PUSHES = new CopyOnWriteArrayList<>();
    private static final HttpServer EXPO = expoDeMentira();

    @DynamicPropertySource
    static void expo(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", () -> "http://127.0.0.1:" + EXPO.getAddress().getPort() + "/send");
    }

    private static HttpServer expoDeMentira() {
        try {
            HttpServer servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            JsonMapper mapa = JsonMapper.builder().build();
            servidor.createContext("/send", troca -> {
                String corpo = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                PUSHES.add(corpo);
                int n = mapa.readTree(corpo).size();
                byte[] resposta = ("{\"data\":[" + String.join(",", java.util.Collections.nCopies(n, "{\"status\":\"ok\"}")) + "]}")
                        .getBytes(StandardCharsets.UTF_8);
                troca.getResponseHeaders().add("Content-Type", "application/json");
                troca.sendResponseHeaders(200, resposta.length);
                troca.getResponseBody().write(resposta);
                troca.close();
            });
            servidor.start();
            return servidor;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @AfterAll
    static void parar() {
        EXPO.stop(0);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ContaLocalRepositorio contas;
    @Autowired private AvisosDoTeste rotina;

    private ApiDeTeste api;

    private record Conta(JsonNode admin, UUID consultoria, UUID usuario, String email, String token) { }

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        PUSHES.clear();
    }

    @AfterEach
    void religarEmail() {
        EmailDeTeste.FALHAR.set(false);
    }

    private Conta conta() throws Exception {
        String email = ApiDeTeste.emailUnico("admin-teste");
        JsonNode admin = api.cadastrarTreinador(email);
        UUID usuario = UUID.fromString(admin.path("usuario").path("id").asString());
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, usuario);
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        jdbc.update("insert into push_token (id, consultoria_id, usuario_id, token, plataforma) values (?, ?, ?, ?, 'ANDROID')",
                UUID.randomUUID(), consultoria, usuario, token);
        return new Conta(admin, consultoria, usuario, email, token);
    }

    private void direitos(Conta c, String situacao, String motivo, String plano, LocalDate ultimoDia) {
        contas.gravarDireitos(new DireitosLocais(c.consultoria(), null, 1, situacao, !"BLOQUEADA".equals(situacao), motivo, ultimoDia,
                plano, "Teste", Map.of(), List.of("EQUIPE"), Instant.now()));
    }

    private void teste(Conta c, LocalDate ultimoDia) {
        direitos(c, "TRIAL", null, "TESTE", ultimoDia);
    }

    private static List<EnviadorDeEmail.Mensagem> avisos(Conta c) {
        return EmailDeTeste.para(c.email()).stream().filter(m -> m.assunto().contains("teste")).toList();
    }

    private static List<String> assuntos(Conta c) {
        return avisos(c).stream().map(EnviadorDeEmail.Mensagem::assunto).toList();
    }

    private static long pushes(Conta c) {
        return PUSHES.stream().filter(p -> p.contains(c.token())).count();
    }

    private List<String> sino(Conta c) {
        return jdbc.queryForList("select titulo from notificacao where usuario_id = ? and tipo = 'TESTE_GRATIS' order by chave",
                String.class, c.usuario());
    }

    @Test
    void osTresMomentosSaemUmaVezCadaMesmoComARotinaRepetida() throws Exception {
        LocalDate ultimo = LocalDate.of(2031, 3, 21);
        Conta c = conta();
        api.criarAluno(c.admin(), "Aluno Fictício Aviso");
        teste(c, ultimo);

        rotina.rodar(ultimo.minusDays(2));
        assertThat(avisos(c)).isEmpty();

        rotina.rodar(ultimo.minusDays(1));
        rotina.rodar(ultimo.minusDays(1));
        assertThat(assuntos(c)).containsExactly("Faltam 2 dias do seu teste");
        assertThat(pushes(c)).isEqualTo(1);
        var email = avisos(c).getFirst();
        assertThat(email.texto()).contains("vai até 21/03", "Você já tem 1 aluno.", "no dia 22", "Escolher plano: ",
                "/treinador/minha-conta?de=aviso");
        assertThat(email.html()).contains("Escolher plano");
        JsonNode push = json.readTree(PUSHES.stream().filter(p -> p.contains(c.token())).findFirst().orElseThrow()).get(0);
        assertThat(push.path("title").asString()).isEqualTo("Faltam 2 dias do teste");
        assertThat(push.path("body").asString()).isEqualTo("Escolha um plano para não parar.");
        assertThat(push.toString()).doesNotContain("Aluno Fictício", "R$");

        rotina.rodar(ultimo);
        rotina.rodar(ultimo);
        assertThat(assuntos(c)).containsExactly("Faltam 2 dias do seu teste", "Hoje é o último dia do seu teste");

        rotina.rodar(ultimo.plusDays(1));
        rotina.rodar(ultimo.plusDays(1));
        rotina.rodar(ultimo.plusDays(2));
        assertThat(assuntos(c)).containsExactly("Faltam 2 dias do seu teste", "Hoje é o último dia do seu teste", "Seu teste acabou");
        assertThat(avisos(c).getLast().texto()).contains("terminou em 21/03", "Nada foi apagado");
        assertThat(pushes(c)).isEqualTo(3);
        assertThat(sino(c)).containsExactlyInAnyOrder("Faltam 2 dias do teste", "Último dia do teste", "Seu teste acabou");
    }

    @Test
    void duasRodadasAoMesmoTempoAvisamUmaVezSo() throws Exception {
        LocalDate hoje = LocalDate.of(2031, 4, 10);
        Conta c = conta();
        teste(c, hoje);

        CompletableFuture.allOf(CompletableFuture.runAsync(() -> rotina.rodar(hoje)),
                CompletableFuture.runAsync(() -> rotina.rodar(hoje))).join();

        assertThat(avisos(c)).hasSize(1);
        assertThat(pushes(c)).isEqualTo(1);
    }

    @Test
    void acabouVaiMesmoQuandoACentralJaBloqueouENuncaParaQuemNaoTeveOUltimoDia() throws Exception {
        LocalDate ultimo = LocalDate.of(2031, 5, 20);
        Conta bloqueada = conta();
        Conta terminadaAntes = conta();
        teste(bloqueada, ultimo);
        // Já tinha terminado quando a rotina entrou no ar (ou já tinha usado o teste): nasce vencida.
        teste(terminadaAntes, ultimo);
        rotina.rodar(ultimo);
        jdbc.update("delete from notificacao where usuario_id = ?", terminadaAntes.usuario());
        int antes = avisos(terminadaAntes).size();

        direitos(bloqueada, "BLOQUEADA", "TESTE_ENCERRADO", "TESTE", ultimo);
        rotina.rodar(ultimo.plusDays(1));

        assertThat(assuntos(bloqueada)).containsExactly("Hoje é o último dia do seu teste", "Seu teste acabou");
        assertThat(avisos(terminadaAntes)).hasSize(antes);
    }

    @Test
    void assinouNaoRecebeEOutroPlanoTambemNao() throws Exception {
        LocalDate hoje = LocalDate.of(2031, 6, 10);
        Conta assinou = conta();
        Conta outroPlano = conta();
        teste(assinou, hoje);
        rotina.rodar(hoje.minusDays(1));
        direitos(assinou, "ATIVA", null, "PREMIUM", hoje);
        direitos(outroPlano, "TRIAL", null, "PREMIUM", hoje);

        rotina.rodar(hoje);
        rotina.rodar(hoje.plusDays(1));

        assertThat(assuntos(assinou)).containsExactly("Faltam 2 dias do seu teste");
        assertThat(avisos(outroPlano)).isEmpty();
        assertThat(pushes(outroPlano)).isZero();
    }

    @Test
    void soOsAdministradoresRecebem() throws Exception {
        LocalDate hoje = LocalDate.of(2031, 7, 10);
        Conta c = conta();
        String perfil = api.post("/perfis", c.admin(), Map.of("nome", "Vê a conta", "permissoes", List.of("CONTA_LER")), 200)
                .path("id").asString();
        String emailMembro = ApiDeTeste.emailUnico("membro-conta");
        JsonNode convite = api.post("/usuarios/convites", c.admin(), Map.of("nome", "Membro Fictício", "email", emailMembro,
                "perfilId", perfil), 200);
        api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        List<EnviadorDeEmail.Mensagem> antes = new ArrayList<>(EmailDeTeste.para(emailMembro));
        teste(c, hoje);

        assertThat(rotina.rodar(hoje)).isEqualTo(1);
        assertThat(EmailDeTeste.para(emailMembro)).hasSameSizeAs(antes);
    }

    @Test
    void emailForaDoArNaoSaiAtrasadoENaoImpedeANotificacao() throws Exception {
        LocalDate hoje = LocalDate.of(2031, 8, 10);
        Conta c = conta();
        teste(c, hoje);
        EmailDeTeste.FALHAR.set(true);
        rotina.rodar(hoje);
        EmailDeTeste.FALHAR.set(false);
        rotina.rodar(hoje);

        assertThat(avisos(c)).isEmpty();
        assertThat(pushes(c)).isEqualTo(1);
        assertThat(sino(c)).containsExactly("Último dia do teste");
    }
}
