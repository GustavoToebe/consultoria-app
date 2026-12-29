package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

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
        "treinos.materiais.atraso-inicial-ms=86400000"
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

    private final Map<String, CentralClient.Resposta> central = new java.util.HashMap<>();
    /** O que acontece enquanto a Central de mentira atende um caminho. */
    private final Map<String, Runnable> aoPedir = new java.util.concurrent.ConcurrentHashMap<>();
    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        jdbc.update("delete from material");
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
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem posts",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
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
