package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.AgenteDisponibilidade;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.web.Fuso;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Em alta": o YouTube é um servidor local de mentira e a IA é o provedor simulado; nada sai da máquina. Vídeos, canais e textos
 * fictícios.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class EmAltaIntegrationTest extends AbstractIntegrationTest {

    private static final String CHAVE = "chave-ficticia-do-youtube";

    record Pedido(String caminho, String consulta, String chave) {
    }

    private static final HttpServer YOUTUBE;
    private static final List<Pedido> PEDIDOS = new CopyOnWriteArrayList<>();
    private static final List<Map<String, Object>> VIDEOS = new CopyOnWriteArrayList<>();
    private static volatile int status = 200;

    static {
        try {
            YOUTUBE = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        JsonMapper json = JsonMapper.builder().build();
        YOUTUBE.createContext("/", troca -> {
            String caminho = troca.getRequestURI().getPath();
            PEDIDOS.add(new Pedido(caminho, troca.getRequestURI().getRawQuery(), troca.getRequestHeaders().getFirst("X-Goog-Api-Key")));
            Object corpo = "/search".equals(caminho)
                    ? Map.of("items", VIDEOS.stream().map(v -> Map.of("id", Map.of("videoId", v.get("id")))).toList())
                    : Map.of("items", VIDEOS);
            byte[] bytes = json.writeValueAsString(corpo).getBytes(StandardCharsets.UTF_8);
            troca.sendResponseHeaders(status, bytes.length);
            try (var saida = troca.getResponseBody()) {
                saida.write(bytes);
            }
        });
        YOUTUBE.start();
    }

    @DynamicPropertySource
    static void youtube(DynamicPropertyRegistry registro) {
        registro.add("treinos.posts.youtube.chave", () -> CHAVE);
        registro.add("treinos.posts.youtube.url", () -> "http://127.0.0.1:" + YOUTUBE.getAddress().getPort());
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EmAlta emAlta;
    @Autowired private EmAltaRepositorio repositorio;
    @Autowired private ProvedorDoAgente provedor;
    @Autowired private AgenteDisponibilidade disponibilidade;

    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        PEDIDOS.clear();
        VIDEOS.clear();
        status = 200;
        jdbc.update("delete from em_alta_do_dia");
        jdbc.update("delete from em_alta_da_equipe");
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private static String id(int n) {
        return "video-" + String.format("%05d", n);
    }

    /** Um vídeo do canal {@code n}, com {@code n * 100} visualizações: o de número maior vem primeiro. */
    private static Map<String, Object> video(int n, String titulo, String descricao) {
        Map<String, Object> snippet = new HashMap<>(Map.of("title", titulo, "channelId", "canal-" + n, "channelTitle", "Canal " + n,
                "description", descricao, "liveBroadcastContent", "none", "defaultAudioLanguage", "pt-BR",
                "publishedAt", Instant.now().minus(1, ChronoUnit.DAYS).toString()));
        return new HashMap<>(Map.of("id", id(n), "snippet", snippet, "statistics", Map.of("viewCount", String.valueOf(n * 100)),
                "status", Map.of("privacyStatus", "public", "madeForKids", false), "contentDetails", Map.of()));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> com(Map<String, Object> video, String bloco, String campo, Object valor) {
        Map<String, Object> novo = new HashMap<>((Map<String, Object>) video.get(bloco));
        novo.put(campo, valor);
        video.put(bloco, novo);
        return video;
    }

    private static void videos(int quantos) {
        for (int i = 1; i <= quantos; i++) {
            VIDEOS.add(video(i, "Agachamento para iniciantes " + i, "Como organizar o treino. Siga @canal e veja em https://exemplo.org"));
        }
    }

    private static Map<String, Object> aprovado(int n) {
        return Map.of("n", n, "porQue", "Fala de uma dúvida comum do item " + n, "comoFazer", "Grave você explicando o assunto " + n);
    }

    private void responder(List<Map<String, Object>> lista) {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto(json.writeValueAsString(lista)));
    }

    private void aprovar(int quantos) {
        List<Map<String, Object>> lista = new ArrayList<>();
        for (int i = 1; i <= quantos; i++) {
            lista.add(aprovado(i));
        }
        responder(lista);
    }

    private JsonNode ler() throws Exception {
        return api.get("/posts/em-alta", admin, 200);
    }

    private List<String> titulos() throws Exception {
        List<String> titulos = new ArrayList<>();
        ler().get("itens").forEach(i -> titulos.add(i.get("titulo").asString()));
        return titulos;
    }

    private void guardar(LocalDate dia, String titulo) {
        jdbc.update("insert into em_alta_do_dia (data, itens, criada_em) values (?, ?::jsonb, ?::timestamptz)", dia,
                json.writeValueAsString(List.of(Map.of("titulo", titulo, "canal", "Canal antigo",
                        "link", "https://www.youtube.com/watch?v=" + id(99), "data", dia.toString(), "porQue", "p", "comoAdaptar", "c"))),
                dia + "T05:20:00-03:00");
    }

    private void daEquipe(Map<String, String>... itens) {
        emAlta.receberDaEquipe(json.valueToTree(List.of(itens)));
    }

    private Map<String, String> escolhido(String titulo, LocalDate validoAte) {
        return Map.of("rede", "INSTAGRAM", "titulo", titulo, "porQue", "Formato simples de gravar", "comoAdaptar", "Grave 5 cenas",
                "link", "https://www.instagram.com/p/ficticio", "data", hoje.toString(), "validoAte", validoAte.toString());
    }

    @Test
    void buscaUmaVezPorDiaComOsDadosDaApiEOsNossosTextos(CapturedOutput saida) throws Exception {
        videos(8);
        aprovar(8);
        emAlta.rodar();
        emAlta.rodar();

        assertThat(PEDIDOS).extracting(Pedido::caminho).containsExactly("/search", "/search", "/search", "/search", "/search",
                "/search", "/videos");
        assertThat(PEDIDOS).allSatisfy(p -> {
            assertThat(p.chave()).isEqualTo(CHAVE);
            assertThat(p.consulta()).doesNotContain(CHAVE);
        });
        assertThat(PEDIDOS.getFirst().consulta()).contains("regionCode=BR", "relevanceLanguage=pt", "type=video",
                "videoDuration=short", "safeSearch=strict", "order=viewCount", "publishedAfter=", "q=treino");
        assertThat(PEDIDOS.getLast().consulta()).contains("part=snippet,contentDetails,statistics,status");

        JsonNode r = ler();
        assertThat(r.get("data").asString()).isEqualTo(hoje.toString());
        assertThat(r.get("atualizadoEm").isNull()).isFalse();
        // Seis, do mais visto para o menos.
        assertThat(r.get("itens")).hasSize(6);
        JsonNode primeiro = r.get("itens").get(0);
        assertThat(primeiro.get("origem").asString()).isEqualTo("YOUTUBE");
        assertThat(primeiro.get("titulo").asString()).isEqualTo("Agachamento para iniciantes 8");
        assertThat(primeiro.get("canal").asString()).isEqualTo("Canal 8");
        assertThat(primeiro.get("link").asString()).isEqualTo("https://www.youtube.com/watch?v=" + id(8));
        assertThat(primeiro.get("data").asString()).isEqualTo(LocalDate.ofInstant(Instant.now().minus(1, ChronoUnit.DAYS), Fuso.BRASILIA).toString());
        assertThat(primeiro.get("porQue").asString()).isEqualTo("Fala de uma dúvida comum do item 1");
        assertThat(primeiro.has("visualizacoes")).isFalse();

        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst())
                .contains("Como organizar o treino", "Canal 8")
                .doesNotContain("@canal", "https://exemplo.org", admin.at("/usuario/email").asString("sem e-mail"));
        assertThat(saida).doesNotContain(CHAVE).doesNotContain("Agachamento para iniciantes");
    }

    @Test
    void oFiltroTiraAntesDaIa() {
        videos(4);
        VIDEOS.add(video(10, "Antes e depois em um mês", "x"));
        VIDEOS.add(video(11, "Treino leve", "Uso de testosterona na preparação"));
        VIDEOS.add(video(12, "Treino de criança", "x"));
        VIDEOS.add(video(13, "Treta entre treinadores", "x"));
        VIDEOS.add(com(video(14, "Workout in English", "x"), "snippet", "defaultAudioLanguage", "en"));
        VIDEOS.add(com(video(15, "Restrito", "x"), "contentDetails", "contentRating", Map.of("ytRating", "ytAgeRestricted")));
        VIDEOS.add(com(video(16, "Para crianças pela API", "x"), "status", "madeForKids", true));
        VIDEOS.add(com(video(17, "Ao vivo agora", "x"), "snippet", "liveBroadcastContent", "live"));
        VIDEOS.add(com(video(18, "Segundo do canal um", "x"), "snippet", "channelId", "canal-4"));
        aprovar(12);
        emAlta.rodar();

        String enviado = ProvedorDoAgenteDeTeste.ENVIADOS.getFirst();
        assertThat(enviado).contains("iniciantes 1", "iniciantes 3", "Segundo do canal um")
                // O canal 4 só entra uma vez: fica o mais visto.
                .doesNotContain("iniciantes 4", "Antes e depois em", "Treino leve", "Treino de criança", "Treta", "Workout", "Restrito",
                        "pela API", "Ao vivo agora");
    }

    @Test
    void oTextoDaIaQueProibeOuCopiaNaoEntraEMenosDeQuatroNaoTrocaOsAnteriores() throws Exception {
        guardar(hoje.minusDays(1), "De ontem");
        videos(6);
        VIDEOS.set(5, video(6, "Como montar a sua semana de treino sem perder o ritmo de sempre", "x"));
        responder(List.of(
                Map.of("n", 1, "porQue", "Como montar a sua semana de treino sem perder o ritmo de sempre", "comoFazer", "Grave"),
                Map.of("n", 2, "porQue", "Perca 5 kg em uma semana", "comoFazer", "Grave"),
                Map.of("n", 3, "porQue", "Siga @alguem", "comoFazer", "Grave"),
                Map.of("n", 4, "porQue", "", "comoFazer", "Grave"),
                Map.of("n", 90, "porQue", "Não existe", "comoFazer", "Grave"),
                aprovado(5), aprovado(6)));
        emAlta.rodar();

        assertThat(titulos()).containsExactly("De ontem");
        assertThat(ler().get("data").asString()).isEqualTo(hoje.minusDays(1).toString());
    }

    @Test
    void respostaVaziaNaoChamaAIaENemApagaOsAnteriores() throws Exception {
        guardar(hoje.minusDays(1), "De ontem");
        emAlta.rodar();

        assertThat(PEDIDOS).extracting(Pedido::caminho).containsOnly("/search").hasSize(6);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(titulos()).containsExactly("De ontem");
    }

    @Test
    void cotaEsgotadaEFalhaMantemOsAnterioresENaoRepetemNoDia(CapturedOutput saida) throws Exception {
        for (int codigo : new int[] {403, 500}) {
            jdbc.update("delete from em_alta_do_dia");
            guardar(hoje.minusDays(1), "De ontem");
            PEDIDOS.clear();
            status = codigo;
            emAlta.rodar();
            emAlta.rodar();

            assertThat(PEDIDOS).hasSize(1);
            assertThat(titulos()).containsExactly("De ontem");
            assertThat(saida).contains("o YouTube respondeu " + codigo);
        }
        assertThat(saida).doesNotContain(CHAVE);
    }

    @Test
    void valeSeteDiasEDepoisSai() throws Exception {
        guardar(hoje.minusDays(6), "No último dia");
        assertThat(titulos()).containsExactly("No último dia");

        jdbc.update("delete from em_alta_do_dia");
        guardar(hoje.minusDays(7), "Venceu");
        assertThat(titulos()).isEmpty();
        status = 500;
        emAlta.rodar();
        assertThat(jdbc.queryForList("select data from em_alta_do_dia", java.sql.Date.class))
                .extracting(java.sql.Date::toLocalDate).containsExactly(hoje);
    }

    @Test
    void osDaEquipeVemNaFrenteESoOsValidos() throws Exception {
        videos(4);
        aprovar(4);
        emAlta.rodar();
        daEquipe(escolhido("Um dia comigo", hoje), escolhido("Vencido", hoje.minusDays(1)),
                Map.of("rede", "ORKUT", "titulo", "Rede errada"),
                Map.of("rede", "TIKTOK", "titulo", "Sem https", "porQue", "p", "comoAdaptar", "c", "link", "http://exemplo.org",
                        "data", hoje.toString(), "validoAte", hoje.toString()));

        JsonNode itens = ler().get("itens");
        assertThat(itens).hasSize(5);
        assertThat(itens.get(0).get("origem").asString()).isEqualTo("EQUIPE");
        assertThat(itens.get(0).get("rede").asString()).isEqualTo("INSTAGRAM");
        assertThat(itens.get(0).get("titulo").asString()).isEqualTo("Um dia comigo");
        assertThat(itens.get(1).get("origem").asString()).isEqualTo("YOUTUBE");

        daEquipe();
        assertThat(ler().get("itens")).hasSize(4);
    }

    @Test
    void semChaveNadaEChamadoESoAparecemOsDaEquipe() {
        guardar(hoje.minusDays(1), "De ontem");
        daEquipe(escolhido("Um dia comigo", hoje));
        var semChave = new EmAlta(repositorio, new ClienteDoYoutube(" ", "http://127.0.0.1:" + YOUTUBE.getAddress().getPort(), json),
                provedor, disponibilidade, json);
        semChave.rodar();

        assertThat(PEDIDOS).isEmpty();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(semChave.ler().itens()).extracting(PostDtos.ItemEmAlta::titulo).containsExactly("Um dia comigo");
        assertThat(semChave.ler().data()).isNull();
        // Sem chave não reserva o dia: com ela, a busca de hoje ainda acontece.
        assertThat(jdbc.queryForObject("select count(*) from em_alta_do_dia where data = ?", Integer.class, hoje)).isZero();
    }

    @Test
    void semPermissaoNaoLe() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem posts",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        api.get("/posts/em-alta", sem, 403);
        api.get("/posts/em-alta", null, 401);
    }
}
