package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.integracao.CentralClient;
import br.com.treinos.api.integracao.IntegracaoProperties;
import br.com.treinos.api.web.NaoEncontradoException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.util.FileSystemUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Materiais da Central (contrato v1, 6.11): o job copia para o bucket (MinIO de teste) o que confere, apaga o que sumiu, e o
 * treinador só vê o que está copiado e no período. A Central é de mentira; o job é montado à mão.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-t:VFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRU",
        "treinos.integracao.chave-saida-id=saida-t",
        "treinos.integracao.chave-saida-segredo=VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV",
        "treinos.integracao.central-url=http://central.invalida",
        "treinos.integracao.saida-agendada=false",
        // O job de verdade não pode correr por fora dos testes, que o montam à mão.
        "treinos.materiais.atraso-inicial-ms=86400000",
        "treinos.videos.pasta=target/videos-de-teste"
})
class MateriaisIntegrationTest extends AbstractIntegrationTest {

    private static final String BASE = "/integracao/v1/produtos/TREINOS/materiais";
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 1, 2, 3};
    private static final byte[] MP4 = {0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 1, 2, 3};

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MaterialRepositorio repositorio;
    @Autowired private ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private EmAlta emAlta;
    @Autowired private ConsultoriaRepository consultorias;
    @Autowired private LogoRepositorio logos;
    @Autowired private LimiteTentativas limite;

    private final Map<String, CentralClient.Resposta> central = new java.util.HashMap<>();
    /** O que acontece enquanto a Central de mentira atende um caminho. */
    private final Map<String, Runnable> aoPedir = new java.util.concurrent.ConcurrentHashMap<>();
    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        jdbc.update("delete from material");
        apagarPasta(VIDEOS);
    }

    /** Retrato vazio: tira do banco e do bucket, que são das classes todas. */
    @AfterEach
    void limpar() throws Exception {
        aoPedir.clear();
        rodar();
    }

    @Test
    void copiaOQueConfereMostraAoTreinadorEApagaOQueSumiu() throws Exception {
        Map<String, Object> video = item("Treino do dia: ção", "VIDEO", null, null, arquivo("CAPA", "image/png", PNG),
                arquivo("STORIES", "video/mp4", MP4));
        assertThat(rodar(video)).isOne();

        UUID id = id(video);
        UUID capa = arquivoId(video, "CAPA");
        UUID stories = arquivoId(video, "STORIES");
        assertThat(MinioDeTeste.ler("materiais/" + id + "/" + stories)).isEqualTo(MP4);

        JsonNode admin = api.novoTreinador();
        JsonNode lista = api.get("/posts/materiais", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("temCapa").asBoolean()).isTrue();
        assertThat(lista.get(0).get("arquivos")).hasSize(1);
        assertThat(lista.get(0).get("arquivos").get(0).get("formato").asString()).isEqualTo("STORIES");

        var resposta = mvc.perform(get("/posts/materiais/" + id + "/capa")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin.get("accessToken").asString()))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(resposta.getContentType()).isEqualTo("image/png");
        assertThat(resposta.getContentAsByteArray()).isEqualTo(PNG);

        JsonNode link = api.post("/posts/materiais/" + id + "/arquivos/" + stories + "/link", admin, null, 200);
        try (HttpClient http = HttpClient.newHttpClient()) {
            var baixado = http.send(HttpRequest.newBuilder(URI.create(link.get("url").asString())).build(),
                    HttpResponse.BodyHandlers.ofByteArray());
            assertThat(baixado.body()).isEqualTo(MP4);
            assertThat(baixado.headers().firstValue("Content-Disposition"))
                    .contains("attachment; filename=\"treino-do-dia-cao-stories.mp4\"");
        }
        api.post("/posts/materiais/" + id + "/arquivos/" + UUID.randomUUID() + "/link", admin, null, 404);

        // Falha da Central mantém o que já está guardado.
        central.put(BASE, new CentralClient.Resposta(503, new byte[0]));
        assertThat(job().buscar()).isEqualTo(-1);
        assertThat(api.get("/posts/materiais", admin, 200)).hasSize(1);

        // Sumiu do retrato: sai do bucket e do banco.
        assertThat(rodar()).isZero();
        assertThat(api.get("/posts/materiais", admin, 200)).isEmpty();
        assertThat(MinioDeTeste.existe("materiais/" + id + "/" + stories)).isFalse();
        assertThat(MinioDeTeste.existe("materiais/" + id + "/" + capa)).isFalse();
        assertThat(jdbc.queryForObject("select count(*) from material", Integer.class)).isZero();
    }

    @Test
    void naoMostraArquivoDivergenteNemForaDoPeriodoNemItemForaDoContrato() throws Exception {
        LocalDate hoje = LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA);
        Map<String, Object> divergente = item("Divergente", "ARTE", null, null, arquivo("FEED", "image/png", PNG));
        Map<String, Object> agendado = item("Agendado", "ARTE", hoje.plusDays(2), null, arquivo("FEED", "image/png", PNG));
        Map<String, Object> vencido = item("Vencido", "ARTE", null, hoje.minusDays(1), arquivo("FEED", "image/png", PNG));
        Map<String, Object> ultimoDia = item("Último dia", "ARTE", hoje, hoje, arquivo("FEED", "image/png", PNG));
        Map<String, Object> foraDoContrato = item("Outro", "PDF", null, null, arquivo("FEED", "image/png", PNG));
        // Mesmo tamanho, outro conteúdo: o SHA-256 não bate.
        byte[] trocado = PNG.clone();
        trocado[10] = 9;
        central.put(caminho(divergente, "FEED"), new CentralClient.Resposta(200, trocado));

        assertThat(rodar(divergente, agendado, vencido, ultimoDia, foraDoContrato)).isEqualTo(3);

        JsonNode admin = api.novoTreinador();
        JsonNode lista = api.get("/posts/materiais", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("titulo").asString()).isEqualTo("Último dia");
        assertThat(lista.get(0).get("ate").asString()).isEqualTo(hoje.toString());
        // Sem CAPA, a primeira imagem serve de capa.
        assertThat(lista.get(0).get("temCapa").asBoolean()).isTrue();
        api.post("/posts/materiais/" + id(agendado) + "/arquivos/" + arquivoId(agendado, "FEED") + "/link", admin, null, 404);
        api.post("/posts/materiais/" + id(divergente) + "/arquivos/" + arquivoId(divergente, "FEED") + "/link", admin, null, 404);

        // Sem a permissão dos posts, 403.
        JsonNode sem = semPosts(admin);
        api.get("/posts/materiais", sem, 403);
        api.post("/posts/materiais/" + id(ultimoDia) + "/arquivos/" + arquivoId(ultimoDia, "FEED") + "/link", sem, null, 403);
    }

    @Test
    void naoDeixaObjetoOrfaoQuandoOutraInstanciaRemoveOMaterialDuranteACopia() throws Exception {
        // Removido antes de marcar copiado; e removido com o 2º arquivo já recusado.
        Map<String, Object> removido = item("Removido", "ARTE", null, null, arquivo("FEED", "image/png", PNG));
        Map<String, Object> pelaMetade = item("Pela metade", "ARTE", null, null, arquivo("FEED", "image/png", PNG),
                arquivo("STORIES", "image/png", PNG));
        central.remove(caminho(pelaMetade, "STORIES"));
        aoPedir.put(caminho(removido, "FEED"), () -> apagarLinha(removido));
        aoPedir.put(caminho(pelaMetade, "STORIES"), () -> apagarLinha(pelaMetade));

        assertThat(rodar(removido, pelaMetade)).isZero();

        assertThat(MinioDeTeste.existe("materiais/" + id(removido) + "/" + arquivoId(removido, "FEED"))).isFalse();
        assertThat(MinioDeTeste.existe("materiais/" + id(pelaMetade) + "/" + arquivoId(pelaMetade, "FEED"))).isFalse();
    }

    @Test
    void downloadParadoTemPrazoENaoSeguraOAgendador() throws Exception {
        Map<String, Object> parado = item("Parado", "ARTE", null, null, arquivo("FEED", "image/png", PNG));
        CountDownLatch pediu = new CountDownLatch(1);
        CountDownLatch solta = new CountDownLatch(1);
        aoPedir.put(caminho(parado, "FEED"), () -> {
            pediu.countDown();
            try {
                solta.await();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        responderRetrato(parado);
        MateriaisDaCentral job = job();
        job.prazo = Duration.ofSeconds(2);

        assertTimeoutPreemptively(Duration.ofSeconds(1), job::periodica);
        assertThat(pediu.await(10, TimeUnit.SECONDS)).isTrue();
        // Com a rodada em curso, outra não começa.
        assertThat(job.buscar()).isEqualTo(-1);
        aoPedir.clear();
        // Estourado o prazo, a trava volta e a rodada seguinte copia.
        int copiados = -1;
        for (int i = 0; i < 100 && copiados < 0; i++) {
            Thread.sleep(100);
            copiados = job.buscar();
        }
        solta.countDown();
        assertThat(copiados).isOne();
    }

    @Test
    void comAIntegracaoDesligadaNaoMostraNadaDoQueJaFoiCopiado() throws Exception {
        Map<String, Object> arte = item("Arte", "ARTE", null, null, arquivo("FEED", "image/png", PNG));
        assertThat(rodar(arte)).isOne();
        var desligada = new IntegracaoProperties(false, "", "", "", "", null, null, false);
        var materiais = new MateriaisService(repositorio, armazenamento, desligada);

        assertThat(materiais.listar()).isEmpty();
        assertThatThrownBy(() -> materiais.capa(id(arte))).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> materiais.link(id(arte), arquivoId(arte, "FEED"))).isInstanceOf(NaoEncontradoException.class);
    }

    /** O mesmo retrato traz os escolhidos do "Em alta": sem o campo, ficam os que havia; lista vazia limpa. */
    @Test
    void oRetratoTrazOsEscolhidosDoEmAlta() throws Exception {
        jdbc.update("delete from em_alta_da_equipe");
        JsonNode admin = api.novoTreinador();
        String hoje = LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA).toString();
        String escolhido = "{\"rede\":\"TIKTOK\",\"titulo\":\"Um dia comigo\",\"porQue\":\"p\",\"comoAdaptar\":\"c\","
                + "\"link\":\"https://www.tiktok.com/@ficticio\",\"data\":\"" + hoje + "\",\"validoAte\":\"" + hoje + "\"}";
        retratoCru("{\"materiais\":[],\"emAlta\":[" + escolhido + "]}");
        assertThat(job().buscar()).isZero();
        assertThat(api.get("/posts/em-alta", admin, 200).get("itens")).hasSize(1);

        retratoCru("{\"materiais\":[]}");
        job().buscar();
        assertThat(api.get("/posts/em-alta", admin, 200).get("itens")).hasSize(1);

        retratoCru("{\"materiais\":[],\"emAlta\":[]}");
        job().buscar();
        assertThat(api.get("/posts/em-alta", admin, 200).get("itens")).isEmpty();
    }

    // ---- Vídeo e papel animado com a marca: a base é um material com o arquivo BASE (parte 6c) ----

    private static final Path VIDEOS = Path.of("target/videos-de-teste");
    /** O pior caso aceito: 10 cenas e 60 s, com um título no limite de letras. */
    private static final Map<String, Object> ROTEIRO = Map.of("cenas", IntStream.range(0, 10).mapToObj(i -> Map.of(
            "inicio", i * 5.7, "fim", (i + 1) * 5.7, "titulo", i == 0 ? "Marque cada série, sem papel: 100% 'fácil'; [ok], sem medo"
                    : "Cena " + (i + 1))).toList(), "encerramento", 3);

    @Test
    void pedeOVideoUmaVezGuardaPorMarcaEMostraOAndamento() throws Exception {
        Map<String, Object> video = comRoteiro(item("Treino no app", "VIDEO", null, null, arquivo("BASE", "video/mp4", MP4)));
        assertThat(rodar(video)).isOne();
        UUID material = id(video);
        JsonNode admin = api.novoTreinador();
        UUID consultoria = consultoriaDe(admin);
        jdbc.update("update consultoria set rede_instagram = 'https://instagram.com/studio.ficticio', logo = ?, "
                + "logo_tipo = 'image/png', cor_primaria = '#22C55E' where id = ?", logoFicticia(), consultoria);

        // Só a base: não é material para baixar, e o arquivo dela não sai por link.
        assertThat(api.get("/posts/materiais", admin, 200)).isEmpty();
        api.post("/posts/materiais/" + material + "/arquivos/" + arquivoId(video, "BASE") + "/link", admin, null, 404);

        JsonNode lista = api.get("/posts/videos", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("versoes")).hasSize(5).allMatch(v -> v.get("situacao").asString().equals("NOVO"));
        api.post("/posts/videos/" + material + "/pedido", admin, Map.of(), 422);
        baixar(admin, material, "?modelo=IMPACTO", 404);

        Map<String, Object> impacto = Map.of("modelo", "IMPACTO");
        assertThat(api.post("/posts/videos/" + material + "/pedido", admin, impacto, 200).get("situacao").asString()).isEqualTo("PREPARANDO");
        Path pedido = unico("fila");
        assertThat(pedido.getFileName().toString()).startsWith(consultoria + "." + material + ".IMPACTO.");
        // Fundo, um título por cena e a cena final.
        assertThat(nomes(pedido)).containsExactlyInAnyOrderElementsOf(Stream.concat(Stream.of("base.mp4", "filtro.txt"),
                IntStream.range(0, 12).mapToObj(i -> i + ".png")).toList());
        assertThat(Files.readAllBytes(pedido.resolve("base.mp4"))).isEqualTo(MP4);
        // Nada do que alguém escreveu chega ao filtro.
        assertThat(Files.readString(pedido.resolve("filtro.txt"))).doesNotContain("treino", "Marque", "studio", "%");
        guardarExemplo(pedido, "video-de-exemplo");

        // Pedir de novo não duplica; a lista continua dizendo que está preparando.
        api.post("/posts/videos/" + material + "/pedido", admin, impacto, 200);
        assertThat(listar("fila")).hasSize(1);
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("PREPARANDO");

        // O contêiner termina.
        Files.createDirectories(VIDEOS.resolve("prontos"));
        Files.write(VIDEOS.resolve("prontos").resolve(pedido.getFileName() + ".mp4"), MP4);
        FileSystemUtils.deleteRecursively(pedido);
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("PRONTO");
        assertThat(api.post("/posts/videos/" + material + "/pedido", admin, impacto, 200).get("situacao").asString()).isEqualTo("PRONTO");
        var baixado = baixar(admin, material, "?modelo=IMPACTO", 200);
        assertThat(baixado.getContentType()).isEqualTo("video/mp4");
        assertThat(baixado.getContentAsByteArray()).isEqualTo(MP4);

        // Outra consultoria vê o mesmo material, mas não o vídeo desta.
        JsonNode outra = api.novoTreinador();
        assertThat(situacao(outra, "IMPACTO")).isEqualTo("NOVO");
        baixar(outra, material, "?modelo=IMPACTO", 404);

        // Mudou a marca: gera de novo, e o antigo sai.
        jdbc.update("update consultoria set cor_primaria = '#C0392B' where id = ?", consultoria);
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("NOVO");
        baixar(admin, material, "?modelo=IMPACTO", 404);
        api.post("/posts/videos/" + material + "/pedido", admin, impacto, 200);
        assertThat(listar("prontos")).isEmpty();
    }

    @Test
    void falhaOuPedidoParadoDeixaTentarDeNovoEAFilaTemTeto() throws Exception {
        Map<String, Object> video = comRoteiro(item("Treino no app", "VIDEO", null, null, arquivo("BASE", "video/mp4", MP4)));
        rodar(video);
        String pedir = "/posts/videos/" + id(video) + "/pedido";
        JsonNode admin = api.novoTreinador();
        Map<String, Object> impacto = Map.of("modelo", "IMPACTO");

        api.post(pedir, admin, impacto, 200);
        Path pedido = unico("fila");
        // Parado na fila: o contêiner não está atendendo.
        Files.setLastModifiedTime(pedido, FileTime.from(Instant.now().minus(Duration.ofHours(2))));
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("FALHOU");
        api.post(pedir, admin, impacto, 200);
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("PREPARANDO");

        // O contêiner falhou.
        FileSystemUtils.deleteRecursively(pedido);
        Files.createDirectories(VIDEOS.resolve("falhas"));
        Files.createFile(VIDEOS.resolve("falhas").resolve(pedido.getFileName()));
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("FALHOU");
        api.post(pedir, admin, impacto, 200);
        assertThat(situacao(admin, "IMPACTO")).isEqualTo("PREPARANDO");
        assertThat(listar("falhas")).isEmpty();

        api.post(pedir, admin, Map.of("modelo", "NEON"), 200);
        api.post(pedir, admin, Map.of("modelo", "MODERNO"), 200);
        assertThat(api.post(pedir, admin, Map.of("modelo", "ELEGANTE"), 429).get("codigo").asString()).isEqualTo("VIDEO_FILA_CHEIA");
        // O que já está a caminho não conta de novo, e a fila cheia de um não trava o outro.
        api.post(pedir, admin, impacto, 200);
        api.post(pedir, api.novoTreinador(), impacto, 200);

        JsonNode sem = semPosts(admin);
        api.get("/posts/videos", sem, 403);
        api.post(pedir, sem, impacto, 403);
        baixar(sem, id(video), "?modelo=IMPACTO", 403);
    }

    @Test
    void papelAnimadoNaoTemEstiloEBaseForaDoContratoEDescartada() throws Exception {
        Map<String, Object> papel = item("Ondas", "PAPEL_DE_PAREDE", null, null, arquivo("BASE", "video/mp4", MP4));
        Map<String, Object> semRoteiro = item("Sem roteiro", "VIDEO", null, null, arquivo("BASE", "video/mp4", MP4));
        Map<String, Object> roteiroRuim = item("Roteiro ruim", "VIDEO", null, null, arquivo("BASE", "video/mp4", MP4));
        roteiroRuim.put("roteiro", Map.of("cenas", List.of(Map.of("inicio", 3, "fim", 1, "titulo", "x"))));
        Map<String, Object> baseNaArte = item("Base na arte", "ARTE", null, null, arquivo("BASE", "video/mp4", MP4));
        assertThat(rodar(papel, semRoteiro, roteiroRuim, baseNaArte)).isOne();

        JsonNode admin = api.novoTreinador();
        JsonNode lista = api.get("/posts/videos", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("tipo").asString()).isEqualTo("PAPEL_DE_PAREDE");
        assertThat(lista.get(0).get("versoes")).hasSize(1);
        assertThat(lista.get(0).get("versoes").get(0).get("modelo").isNull()).isTrue();

        api.post("/posts/videos/" + id(papel) + "/pedido", admin, Map.of(), 200);
        Path pedido = unico("fila");
        assertThat(nomes(pedido)).containsExactlyInAnyOrder("base.mp4", "filtro.txt");
        guardarExemplo(pedido, "video-de-exemplo-papel");

        // Sem a pasta do contêiner, nada aparece.
        var desligado = new VideosDaMarcaService(null, new FilaDeVideos("", Clock.systemUTC()), consultorias, logos, limite, json);
        assertThat(desligado.listar()).isEmpty();
        assertThatThrownBy(() -> desligado.pedir(id(papel), null)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> desligado.arquivo(id(papel), null)).isInstanceOf(NaoEncontradoException.class);
    }

    private JsonNode semPosts(JsonNode admin) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem posts",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static byte[] logoFicticia() throws Exception {
        var imagem = new java.awt.image.BufferedImage(400, 200, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var g = imagem.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillOval(100, 0, 200, 200);
        g.dispose();
        var saida = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(imagem, "png", saida);
        return saida.toByteArray();
    }

    private static Map<String, Object> comRoteiro(Map<String, Object> item) {
        item.put("roteiro", ROTEIRO);
        return item;
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private String situacao(JsonNode login, String modelo) throws Exception {
        for (JsonNode v : api.get("/posts/videos", login, 200).get(0).get("versoes")) {
            if (v.get("modelo").asString().equals(modelo)) {
                return v.get("situacao").asString();
            }
        }
        return null;
    }

    private org.springframework.mock.web.MockHttpServletResponse baixar(JsonNode login, UUID material, String consulta, int esperado)
            throws Exception {
        return mvc.perform(get("/posts/videos/" + material + "/arquivo" + consulta)
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn().getResponse();
    }

    private static List<Path> listar(String pasta) throws Exception {
        Path p = VIDEOS.resolve(pasta);
        if (!Files.exists(p)) {
            return List.of();
        }
        try (var itens = Files.list(p)) {
            return itens.toList();
        }
    }

    private static Path unico(String pasta) throws Exception {
        List<Path> itens = listar(pasta);
        assertThat(itens).hasSize(1);
        return itens.getFirst();
    }

    private static List<String> nomes(Path pasta) throws Exception {
        try (var itens = Files.list(pasta)) {
            return itens.map(p -> p.getFileName().toString()).toList();
        }
    }

    /** A pasta de trabalho de verdade, para conferir à mão com o ffmpeg do contêiner ({@code video/}). */
    private static void guardarExemplo(Path pedido, String nome) throws Exception {
        Path destino = Path.of("target", nome);
        apagarPasta(destino);
        FileSystemUtils.copyRecursively(pedido, destino);
    }

    private static void apagarPasta(Path pasta) {
        try {
            FileSystemUtils.deleteRecursively(pasta);
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    private void retratoCru(String corpo) {
        central.put(BASE, new CentralClient.Resposta(200, corpo.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    }

    private void apagarLinha(Map<String, Object> item) {
        jdbc.update("delete from material where id = ?", id(item));
    }

    private MateriaisDaCentral job() throws Exception {
        CentralClient cliente = mock(CentralClient.class);
        when(cliente.get(anyString())).thenAnswer(c -> {
            String caminho = c.getArgument(0, String.class);
            aoPedir.getOrDefault(caminho, () -> { }).run();
            return central.getOrDefault(caminho, new CentralClient.Resposta(404, new byte[0]));
        });
        var props = new IntegracaoProperties(true, "", "", "", "http://central.invalida", null, null, false);
        return new MateriaisDaCentral(cliente, props, repositorio, armazenamento, json, transacoes, emAlta);
    }

    @SafeVarargs
    private int rodar(Map<String, Object>... itens) throws Exception {
        responderRetrato(itens);
        return job().buscar();
    }

    @SafeVarargs
    private void responderRetrato(Map<String, Object>... itens) {
        central.put(BASE, new CentralClient.Resposta(200,
                json.writeValueAsString(Map.of("materiais", List.of(itens))).getBytes(StandardCharsets.UTF_8)));
    }

    /** Monta o item do retrato e deixa os bytes de cada arquivo na Central de mentira. */
    @SafeVarargs
    private Map<String, Object> item(String titulo, String tipo, LocalDate de, LocalDate ate, Map<String, Object>... arquivos) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", UUID.randomUUID().toString());
        item.put("titulo", titulo);
        item.put("tipo", tipo);
        item.put("legenda", "Legenda pronta");
        item.put("apareceDe", de == null ? null : de.toString());
        item.put("apareceAte", ate == null ? null : ate.toString());
        item.put("publicadoEm", "2026-12-29T12:00:00Z");
        item.put("arquivos", List.of(arquivos));
        for (Map<String, Object> a : arquivos) {
            byte[] bytes = "video/mp4".equals(a.get("tipoDeConteudo")) ? MP4 : PNG;
            central.put(BASE + "/" + item.get("id") + "/arquivos/" + a.get("id"), new CentralClient.Resposta(200, bytes));
        }
        return item;
    }

    private static Map<String, Object> arquivo(String formato, String tipo, byte[] bytes) {
        try {
            return Map.of("id", UUID.randomUUID().toString(), "formato", formato, "tipoDeConteudo", tipo, "tamanho", bytes.length,
                    "sha256", HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static UUID id(Map<String, Object> item) {
        return UUID.fromString((String) item.get("id"));
    }

    private static UUID arquivoId(Map<String, Object> item, String formato) {
        return ((List<?>) item.get("arquivos")).stream().map(a -> (Map<?, ?>) a).filter(a -> formato.equals(a.get("formato")))
                .map(a -> UUID.fromString((String) a.get("id"))).findFirst().orElseThrow();
    }

    private static String caminho(Map<String, Object> item, String formato) {
        return BASE + "/" + item.get("id") + "/arquivos/" + arquivoId(item, formato);
    }
}
