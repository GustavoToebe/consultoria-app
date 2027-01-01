package br.com.treinos.api.biblioteca;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.fotos.FotosManutencao;
import br.com.treinos.api.fotos.Mp4DeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Vídeo próprio do exercício contra o MinIO de teste, com o envio de verdade pela URL pré-assinada. O limite da consultoria é
 * baixo (200 mil bytes) para a cota caber em vídeos pequenos. Só dados fictícios; os "vídeos" são caixas de MP4 sem imagem.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {"treinos.exercicio-video.limite-por-consultoria=200000B",
        "treinos.exercicio-video.envios-por-dia=20"})
class ExercicioVideoIntegrationTest extends AbstractIntegrationTest {

    private static final int LIMITE = 200_000;

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private FotosManutencao manutencao;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID consultoria;
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        consultoria = consultoriaDe(treinador);
    }

    // ---- apoio ----

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private UUID novoExercicio(String nome) throws Exception {
        return UUID.fromString(api.post("/exercicios", treinador, Map.of("nome", nome, "modalidade", "LIVRE"), 200)
                .get("id").asString());
    }

    private String chave(UUID id) {
        return "consultorias/" + consultoria + "/exercicios/" + id + ".mp4";
    }

    private UUID envioDe(JsonNode iniciado) {
        return banco.queryForObject("select envio_id from exercicio_video where id = ?::uuid", UUID.class,
                iniciado.path("videoId").asString());
    }

    private JsonNode iniciar(JsonNode login, UUID exercicio, long tamanho, String tipo, int duracao, int esperado)
            throws Exception {
        return api.post("/exercicios/" + exercicio + "/video/iniciar", login,
                Map.of("tamanho", tamanho, "contentType", tipo, "duracaoSegundos", duracao), esperado);
    }

    private JsonNode iniciar(UUID exercicio, int tamanho, int esperado) throws Exception {
        return iniciar(treinador, exercicio, tamanho, "video/mp4", 4, esperado);
    }

    private JsonNode confirmar(UUID exercicio, JsonNode iniciado, int esperado) throws Exception {
        return api.post("/exercicios/" + exercicio + "/video/" + iniciado.path("videoId").asString() + "/confirmar", treinador,
                null, esperado);
    }

    private int enviarAoBucket(JsonNode iniciado, byte[] corpo) throws Exception {
        HttpRequest.Builder pedido = HttpRequest.newBuilder(URI.create(iniciado.path("urlPut").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(corpo));
        iniciado.path("cabecalhos").properties().forEach(e -> pedido.header(e.getKey(), e.getValue().asString()));
        return http.send(pedido.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    private UUID videoPronto(UUID exercicio, int tamanho) throws Exception {
        JsonNode iniciado = iniciar(exercicio, tamanho, 200);
        assertThat(enviarAoBucket(iniciado, Mp4DeTeste.video(tamanho, 4_000))).isEqualTo(200);
        confirmar(exercicio, iniciado, 200);
        return UUID.fromString(iniciado.path("videoId").asString());
    }

    private int linhas(UUID exercicio) {
        return banco.queryForObject("select count(*) from exercicio_video where exercicio_id = ?", Integer.class, exercicio);
    }

    private int naFila(UUID objeto) {
        return banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, objeto);
    }

    /** A fila é de todos os testes: vence o objeto deste e roda o job até ele sair (o lote é de 50). */
    private void esvaziarAte(UUID objeto) {
        banco.update("update foto_remocao set proxima_tentativa = now() - interval '1 second' where objeto = ?", objeto);
        for (int i = 0; i < 20 && naFila(objeto) > 0; i++) {
            manutencao.esvaziarFila();
        }
        assertThat(naFila(objeto)).isZero();
    }

    private long usado() throws Exception {
        return api.get("/exercicios/videos/uso", treinador, 200).path("usadoBytes").asLong();
    }

    private JsonNode daBiblioteca(UUID exercicio) throws Exception {
        for (JsonNode e : api.get("/exercicios", treinador, 200)) {
            if (exercicio.toString().equals(e.get("id").asString())) {
                return e;
            }
        }
        throw new AssertionError("exercício fora da lista");
    }

    private void soComPermissoes(JsonNode login, String... codigos) {
        String usuario = login.path("usuario").path("id").asString();
        UUID perfil = UUID.randomUUID();
        banco.update("insert into perfil(id, consultoria_id, nome) values (?, ?, ?)", perfil, consultoria, "Perfil fictício " + perfil);
        for (String codigo : codigos) {
            banco.update("insert into perfil_permissao(perfil_id, codigo) values (?, ?)", perfil, codigo);
        }
        banco.update("update usuario set perfil_id = ? where id = ?::uuid", perfil, usuario);
    }

    private ConteudoTreino treinoCom(UUID exercicio) throws Exception {
        ObjectNode arvore = (ObjectNode) json.valueToTree(ApiDeTeste.treino().conteudo());
        ((ObjectNode) arvore.get("sessoes").get(0).get("exercicios").get(0)).put("exercicioId", exercicio.toString());
        return json.treeToValue(arvore, ConteudoTreino.class);
    }

    // ---- equipe ----

    @Test
    void envioConfirmadoViraOVideoDoExercicioENadaDoQueVierDepoisPelaUrlMudaEle() throws Exception {
        UUID exercicio = novoExercicio("Exercício fictício com vídeo");
        byte[] mp4 = Mp4DeTeste.video(3_000, 6_000);
        JsonNode iniciado = iniciar(treinador, exercicio, mp4.length, "video/mp4", 6, 200);
        UUID video = UUID.fromString(iniciado.path("videoId").asString());
        UUID envio = envioDe(iniciado);
        // O CORS do bucket só libera content-type.
        assertThat(iniciado.path("cabecalhos").properties()).extracting(Map.Entry::getKey).containsExactly("Content-Type");
        assertThat(iniciado.path("urlPut").asString()).contains(chave(envio)).doesNotContain(video.toString());
        assertThat(usado()).isEqualTo(3_000);
        assertThat(daBiblioteca(exercicio).get("videoProprio").isNull()).isTrue();
        api.get("/exercicios/" + exercicio + "/video/link", treinador, 404);

        assertThat(enviarAoBucket(iniciado, mp4)).isEqualTo(200);
        JsonNode pronto = confirmar(exercicio, iniciado, 200).get("videoProprio");
        assertThat(pronto.path("videoId").asString()).isEqualTo(video.toString());
        assertThat(pronto.path("tamanho").asInt()).isEqualTo(3_000);
        assertThat(pronto.path("duracaoSegundos").asInt()).isEqualTo(6);
        assertThat(pronto.path("enviadoEm").asString()).isNotBlank();
        // Repetir devolve o mesmo.
        assertThat(confirmar(exercicio, iniciado, 200).get("videoProprio").path("videoId").asString()).isEqualTo(video.toString());

        assertThat(MinioDeTeste.ler(chave(video))).isEqualTo(mp4);
        assertThat(MinioDeTeste.existe(chave(envio))).isFalse();
        assertThat(naFila(video)).isZero();
        // A URL de envio ainda vale: regravar por ela (agora com localização) não alcança o vídeo, e a fila apaga a sobra.
        assertThat(enviarAoBucket(iniciado, Mp4DeTeste.videoComLocalizacao(3_000))).isEqualTo(200);
        assertThat(MinioDeTeste.ler(chave(video))).isEqualTo(mp4);
        esvaziarAte(envio);
        assertThat(MinioDeTeste.existe(chave(envio))).isFalse();
        assertThat(MinioDeTeste.existe(chave(video))).isTrue();

        JsonNode link = api.get("/exercicios/" + exercicio + "/video/link", treinador, 200);
        assertThat(link.path("videoId").asString()).isEqualTo(video.toString());
        assertThat(link.path("url").asString()).contains(chave(video)).contains("X-Amz-Expires=300");
        assertThat(http.send(HttpRequest.newBuilder(URI.create(link.path("url").asString())).build(),
                HttpResponse.BodyHandlers.ofByteArray()).body()).isEqualTo(mp4);
        assertThat(daBiblioteca(exercicio).toString()).contains(video.toString()).doesNotContain("X-Amz");
        assertThat(api.get("/exercicios/pagina?video=true", treinador, 200).get("itens")).hasSize(1);
        JsonNode uso = api.get("/exercicios/videos/uso", treinador, 200);
        assertThat(uso.path("usadoBytes").asLong()).isEqualTo(3_000);
        assertThat(uso.path("limiteBytes").asLong()).isEqualTo(LIMITE);
        assertThat(uso.path("habilitado").asBoolean()).isTrue();
        assertThat(banco.queryForList("select resumo from auditoria where acao = 'EXERCICIO_VIDEO_ENVIADO' and entidade_id = ?",
                String.class, exercicio)).containsExactly("Enviou o vídeo de um exercício da biblioteca.");
    }

    @Test
    void foraDosLimitesArquivoErradoELocalizacaoSaoRecusadosEApagados() throws Exception {
        UUID exercicio = novoExercicio("Exercício fictício recusado");
        for (JsonNode erro : List.of(
                iniciar(treinador, exercicio, 5 * 1024 * 1024 + 1, "video/mp4", 4, 422),
                iniciar(treinador, exercicio, 0, "video/mp4", 4, 422),
                iniciar(treinador, exercicio, 1_000, "video/mp4", 21, 422),
                iniciar(treinador, exercicio, 1_000, "video/mp4", 0, 422),
                iniciar(treinador, exercicio, 1_000, "video/quicktime", 4, 422))) {
            assertThat(erro.path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        }
        assertThat(linhas(exercicio)).isZero();

        recusado(exercicio, Mp4DeTeste.videoComLocalizacao(2_000), 2_000, 422, "VIDEO_COM_METADADOS");
        recusado(exercicio, new byte[2_000], 2_000, 422, "MIDIA_INVALIDA");
        recusado(exercicio, Mp4DeTeste.video(2_000, 25_000), 2_000, 422, "MIDIA_INVALIDA");
        // Nada chegou ao bucket.
        recusado(exercicio, null, 2_000, 409, "MIDIA_NAO_ENVIADA");
    }

    private void recusado(UUID exercicio, byte[] corpo, int declarado, int status, String codigo) throws Exception {
        JsonNode iniciado = iniciar(exercicio, declarado, 200);
        UUID video = UUID.fromString(iniciado.path("videoId").asString());
        UUID envio = envioDe(iniciado);
        if (corpo != null) {
            assertThat(enviarAoBucket(iniciado, corpo)).isEqualTo(200);
        }
        assertThat(confirmar(exercicio, iniciado, status).path("codigo").asString()).isEqualTo(codigo);
        assertThat(linhas(exercicio)).isZero();
        assertThat(MinioDeTeste.existe(chave(envio))).isFalse();
        assertThat(MinioDeTeste.existe(chave(video))).isFalse();
        // O envio continua marcado: a URL ainda vale e um arquivo pode chegar depois.
        assertThat(naFila(envio)).isEqualTo(1);
    }

    @Test
    void trocarSoTiraOAntigoQuandoONovoEConfirmadoERemoverApagaPelaFila() throws Exception {
        UUID exercicio = novoExercicio("Exercício fictício de troca");
        UUID antigo = videoPronto(exercicio, 2_000);

        // Um envio recusado não mexe no vídeo atual.
        JsonNode ruim = iniciar(exercicio, 2_500, 200);
        assertThat(enviarAoBucket(ruim, Mp4DeTeste.videoComLocalizacao(2_500))).isEqualTo(200);
        confirmar(exercicio, ruim, 422);
        assertThat(daBiblioteca(exercicio).get("videoProprio").path("videoId").asString()).isEqualTo(antigo.toString());

        // Um envio novo descarta o envio anterior ainda não confirmado.
        JsonNode abandonado = iniciar(exercicio, 2_500, 200);
        JsonNode novo = iniciar(exercicio, 3_000, 200);
        assertThat(linhas(exercicio)).isEqualTo(2);
        confirmar(exercicio, abandonado, 404);
        assertThat(api.get("/exercicios/" + exercicio + "/video/link", treinador, 200).path("videoId").asString())
                .isEqualTo(antigo.toString());

        assertThat(enviarAoBucket(novo, Mp4DeTeste.video(3_000, 4_000))).isEqualTo(200);
        confirmar(exercicio, novo, 200);
        UUID atual = UUID.fromString(novo.path("videoId").asString());
        assertThat(atual).isNotEqualTo(antigo);
        assertThat(linhas(exercicio)).isEqualTo(1);
        assertThat(usado()).isEqualTo(3_000);
        assertThat(naFila(antigo)).isEqualTo(1);
        esvaziarAte(antigo);
        assertThat(MinioDeTeste.existe(chave(antigo))).isFalse();
        assertThat(MinioDeTeste.existe(chave(atual))).isTrue();

        // Remover vale também para exercício inativado, que ainda ocupa espaço; enviar para ele, não.
        api.delete("/exercicios/" + exercicio, treinador, 204);
        iniciar(exercicio, 1_000, 404);
        assertThat(api.delete("/exercicios/" + exercicio + "/video", treinador, 200).get("videoProprio").isNull()).isTrue();
        api.delete("/exercicios/" + exercicio + "/video", treinador, 404);
        esvaziarAte(atual);
        assertThat(MinioDeTeste.existe(chave(atual))).isFalse();
        assertThat(usado()).isZero();
        assertThat(banco.queryForObject("select count(*) from auditoria where acao = 'EXERCICIO_VIDEO_REMOVIDO' and entidade_id = ?",
                Integer.class, exercicio)).isEqualTo(1);
    }

    @Test
    void passarDosEnviosDoDiaRecusaSoAConsultoriaQueEnviou() throws Exception {
        UUID exercicio = novoExercicio("Remada fictícia");
        for (int i = 0; i < 20; i++) {
            iniciar(exercicio, 1_000, 200);
        }
        assertThat(iniciar(exercicio, 1_000, 422).path("codigo").asString()).isEqualTo("VIDEO_LIMITE_DIARIO");
        JsonNode outra = api.novoTreinador();
        UUID deFora = UUID.fromString(api.post("/exercicios", outra, Map.of("nome", "Agachamento fictício", "modalidade", "LIVRE"), 200)
                .get("id").asString());
        iniciar(outra, deFora, 1_000, "video/mp4", 4, 200);
    }

    @Test
    void envioAbandonadoVenceELiberaOEspaco() throws Exception {
        UUID exercicio = novoExercicio("Exercício fictício abandonado");
        JsonNode iniciado = iniciar(exercicio, 2_000, 200);
        assertThat(enviarAoBucket(iniciado, Mp4DeTeste.video(2_000, 4_000))).isEqualTo(200);
        banco.update("update exercicio_video set criado_em = now() - interval '21 minutes' where exercicio_id = ?", exercicio);

        assertThat(usado()).isZero();
        assertThat(confirmar(exercicio, iniciado, 409).path("codigo").asString()).isEqualTo("MIDIA_NAO_ENVIADA");
        UUID envio = envioDe(iniciado);
        esvaziarAte(envio);
        assertThat(MinioDeTeste.existe(chave(envio))).isFalse();
    }

    @Test
    void oEspacoDaConsultoriaTemLimiteETrocarNoMesmoExercicioNaoContaEmDobro() throws Exception {
        UUID primeiro = novoExercicio("Exercício fictício um");
        UUID segundo = novoExercicio("Exercício fictício dois");
        videoPronto(primeiro, 150_000);

        assertThat(iniciar(segundo, LIMITE - 150_000 + 1, 422).path("codigo").asString()).isEqualTo("VIDEO_ESPACO_CHEIO");
        assertThat(linhas(segundo)).isZero();
        iniciar(segundo, LIMITE - 150_000, 200);
        // Cheio; o novo vídeo do primeiro entra no lugar do atual.
        assertThat(iniciar(segundo, LIMITE - 150_000 + 1, 422).path("codigo").asString()).isEqualTo("VIDEO_ESPACO_CHEIO");
        iniciar(primeiro, 150_000, 200);
        assertThat(iniciar(primeiro, 150_001, 422).path("codigo").asString()).isEqualTo("VIDEO_ESPACO_CHEIO");

        api.delete("/exercicios/" + primeiro + "/video", treinador, 200);
        iniciar(primeiro, 150_000, 200);
    }

    @Test
    void doisEnviosAoMesmoTempoNaoPassamJuntosDoLimite() throws Exception {
        ExecutorService doisAoMesmoTempo = Executors.newVirtualThreadPerTaskExecutor();
        for (int vez = 0; vez < 5; vez++) {
            treinador = api.novoTreinador();
            List<UUID> exercicios = List.of(novoExercicio("Simultâneo fictício um"), novoExercicio("Simultâneo fictício dois"));
            CyclicBarrier juntos = new CyclicBarrier(2);
            List<CompletableFuture<Integer>> pedidos = exercicios.stream().map(e -> CompletableFuture.supplyAsync(() -> {
                try {
                    juntos.await(10, TimeUnit.SECONDS);
                    return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                                    .post("/exercicios/" + e + "/video/iniciar")
                                    .header("X-Treinos-Cliente", "nativo").header("Authorization", ApiDeTeste.bearer(treinador))
                                    .contentType("application/json")
                                    .content("{\"tamanho\":120000,\"contentType\":\"video/mp4\",\"duracaoSegundos\":4}"))
                            .andReturn().getResponse().getStatus();
                } catch (Exception falha) {
                    throw new IllegalStateException(falha);
                }
            }, doisAoMesmoTempo)).toList();
            assertThat(pedidos.stream().map(CompletableFuture::join).sorted().toList()).containsExactly(200, 422);
        }
    }

    @Test
    void doisConfirmarAoMesmoTempoDevolvemOMesmoVideoPronto() throws Exception {
        ExecutorService juntos = Executors.newVirtualThreadPerTaskExecutor();
        UUID exercicio = novoExercicio("Exercício fictício confirmado em dobro");
        for (int vez = 0; vez < 5; vez++) {
            JsonNode iniciado = iniciar(exercicio, 3_000, 200);
            assertThat(enviarAoBucket(iniciado, Mp4DeTeste.video(3_000, 4_000))).isEqualTo(200);
            CyclicBarrier largada = new CyclicBarrier(2);
            List<CompletableFuture<String>> pedidos = List.of(1, 2).stream().map(n -> CompletableFuture.supplyAsync(() -> {
                try {
                    largada.await(10, TimeUnit.SECONDS);
                    return confirmar(exercicio, iniciado, 200).path("videoProprio").path("videoId").asString();
                } catch (Exception falha) {
                    throw new IllegalStateException(falha);
                }
            }, juntos)).toList();
            assertThat(pedidos.stream().map(CompletableFuture::join).toList()).containsOnly(iniciado.path("videoId").asString());
            assertThat(MinioDeTeste.existe(chave(UUID.fromString(iniciado.path("videoId").asString())))).isTrue();
        }
        assertThat(linhas(exercicio)).isEqualTo(1);
    }

    @Test
    void outraConsultoriaRecebe404ESemPermissaoDeAlterarNaoEnviaNemRemove() throws Exception {
        UUID exercicio = novoExercicio("Exercício fictício isolado");
        UUID video = videoPronto(exercicio, 2_000);
        JsonNode pendente = iniciar(exercicio, 2_000, 200);

        JsonNode outro = api.novoTreinador();
        iniciar(outro, exercicio, 1_000, "video/mp4", 4, 404);
        api.post("/exercicios/" + exercicio + "/video/" + pendente.path("videoId").asString() + "/confirmar", outro, null, 404);
        api.delete("/exercicios/" + exercicio + "/video", outro, 404);
        api.get("/exercicios/" + exercicio + "/video/link", outro, 404);
        assertThat(api.get("/exercicios/videos/uso", outro, 200).path("usadoBytes").asLong()).isZero();
        // O videoId de um exercício não vale em outro.
        UUID vizinho = novoExercicio("Exercício fictício vizinho");
        api.post("/exercicios/" + vizinho + "/video/" + video + "/confirmar", treinador, null, 404);

        soComPermissoes(treinador, "BIBLIOTECA_LER");
        iniciar(exercicio, 1_000, 403);
        confirmar(exercicio, pendente, 403);
        api.delete("/exercicios/" + exercicio + "/video", treinador, 403);
        api.get("/exercicios/" + exercicio + "/video/link", treinador, 200);
        api.get("/exercicios/videos/uso", treinador, 200);
    }

    // ---- aluno ----

    @Test
    void alunoSoRecebeLinkDeExercicioDoPlanoPublicadoDele() throws Exception {
        UUID noPlano = novoExercicio("Exercício fictício no plano");
        UUID foraDoPlano = novoExercicio("Exercício fictício fora do plano");
        UUID video = videoPronto(noPlano, 2_000);
        videoPronto(foraDoPlano, 2_000);
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício Vídeo");
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        String rota = "/aluno/exercicios/" + noPlano + "/video/link";

        api.get(rota, login, 404);
        api.publicarTreino(treinador, aluno, treinoCom(noPlano));

        JsonNode lista = api.get("/aluno/exercicios/demonstracoes", login, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).path("exercicioId").asString()).isEqualTo(noPlano.toString());
        assertThat(lista.get(0).path("videoProprio").path("videoId").asString()).isEqualTo(video.toString());
        assertThat(lista.get(0).path("videoProprio").path("tamanho").asInt()).isEqualTo(2_000);
        JsonNode link = api.get(rota, login, 200);
        assertThat(link.path("videoId").asString()).isEqualTo(video.toString());
        assertThat(link.path("url").asString()).contains(chave(video));
        api.get("/aluno/exercicios/" + foraDoPlano + "/video/link", login, 404);
        api.get("/exercicios/" + noPlano + "/video/link", login, 403);
        iniciar(login, noPlano, 1_000, "video/mp4", 4, 403);
        api.delete("/exercicios/" + noPlano + "/video", login, 403);
        api.get("/exercicios/videos/uso", login, 403);

        // Outro aluno sem o exercício e aluno de outra consultoria.
        UUID semPlano = api.criarAluno(treinador, "Aluno Fictício Sem Plano");
        api.get(rota, api.convidarEEntrar(treinador, semPlano), 404);
        JsonNode outroTreinador = api.novoTreinador();
        UUID deFora = api.criarAluno(outroTreinador, "Aluno Fictício De Fora");
        api.get(rota, api.convidarEEntrar(outroTreinador, deFora), 404);

        api.delete("/exercicios/" + noPlano + "/video", treinador, 200);
        api.get(rota, login, 404);
        assertThat(api.get("/aluno/exercicios/demonstracoes", login, 200)).isEmpty();
    }
}
