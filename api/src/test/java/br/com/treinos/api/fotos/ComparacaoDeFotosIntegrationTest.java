package br.com.treinos.api.fotos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import javax.sql.DataSource;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Comparação de fotos: linha do tempo, autorização e JPEG no servidor. Só quadrados coloridos. */
@AutoConfigureMockMvc
class ComparacaoDeFotosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private DataSource dataSource;
    @MockitoSpyBean private ArmazenamentoDeFotos bucket;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode loginAluno;
    private UUID aluno;
    private String pasta;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno Fictício Fotos");
        loginAluno = api.convidarEEntrar(treinador, aluno);
        pasta = publicarPasta(LocalDate.now(Fuso.BRASILIA));
    }

    @Test
    void linhaDoTempoPesoIsolamentoEImagem() throws Exception {
        AnamneseEnviada anamnese = anamneseComFoto();
        String fotoAnamnese = anamnese.foto();
        String fotoCostas = anamnese.outra();
        banco.update("update anamnese set enviada_em = now() - interval '10 days' where id = ?::uuid", anamnese.id());

        UUID azul = subir(FotosDeTeste.jpeg(Color.BLUE));
        UUID verde = subir(FotosDeTeste.jpeg(Color.GREEN));
        UUID extra = subir(FotosDeTeste.jpeg(Color.YELLOW));
        UUID pendente = subir(FotosDeTeste.jpeg(Color.MAGENTA));
        JsonNode enviada = enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", List.of(azul.toString(), verde.toString(), extra.toString())), 200);
        banco.update("update atualizacao_foto set removida_em = now() where id = ?::uuid", extra);

        JsonNode linha = api.get("/alunos/" + aluno + "/fotos", treinador, 200);
        assertThat(linha).hasSize(4);
        assertThat(linha.get(0).path("origem").asString()).isEqualTo("ANAMNESE");
        assertThat(linha.get(0).path("fotoId").asString()).isEqualTo(fotoAnamnese);
        assertThat(linha.get(0).path("posicao").asString()).isEqualTo("Foto de costas");
        assertThat(linha.get(0).path("pesoKg").isNull()).isTrue();
        assertThat(linha.get(1).path("origem").asString()).isEqualTo("ANAMNESE");
        assertThat(linha.get(1).path("fotoId").asString()).isEqualTo(fotoCostas);
        assertThat(linha.get(2).path("origem").asString()).isEqualTo("ATUALIZACAO");
        assertThat(linha.get(2).path("origemId").asString()).isEqualTo(enviada.path("id").asString());
        assertThat(linha.get(2).path("posicao").asString()).isEqualTo("Fotos em jejum");
        assertThat(linha.get(2).path("ordem").asInt()).isZero();
        assertThat(linha.get(2).path("pesoKg").decimalValue()).isEqualByComparingTo("80.5");
        assertThat(linha.get(3).path("ordem").asInt()).isEqualTo(1);
        assertThat(linha.valueStream().map(n -> n.path("fotoId").asString())).doesNotContain(pendente.toString(), extra.toString());

        JsonNode doAluno = api.get("/aluno/fotos/linha-do-tempo", loginAluno, 200);
        assertThat(doAluno).hasSize(4);
        JsonNode outra = api.novoTreinador();
        api.get("/alunos/" + aluno + "/fotos", outra, 404);

        MvcResult semAutorizacao = comparar(List.of(azul, verde), false, 409);
        assertThat(api.ler(semAutorizacao).path("codigo").asString()).isEqualTo("USO_DE_IMAGEM_NAO_AUTORIZADO");

        JsonNode autorizado = api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        assertThat(autorizado.path("autorizadoEm").isNull()).isFalse();
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        assertThat(contagem("USO_DE_IMAGEM_AUTORIZADO")).isEqualTo(1);
        assertThat(api.get("/alunos/" + aluno + "/exportacao", treinador, 200).path("cadastro").path("usoDeImagemAutorizadoEm").isNull()).isFalse();
        MvcResult semLogo = comparar(List.of(azul, verde), true, 422);
        assertThat(api.ler(semLogo).path("codigo").asString()).isEqualTo("SEM_LOGO");

        MvcResult jpeg = comparar(List.of(azul, verde), false, 200);
        assertThat(jpeg.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(jpeg.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(jpeg.getResponse().getHeader("Content-Disposition")).contains("stories.jpg");
        byte[] bytes = jpeg.getResponse().getContentAsByteArray();
        assertThat(JpegSemMetadados.temMetadados(bytes)).isFalse();
        BufferedImage imagem = ImageIO.read(new ByteArrayInputStream(bytes));
        assertThat(imagem.getWidth()).isEqualTo(1080);
        assertThat(imagem.getHeight()).isEqualTo(1920);

        enviarLogo();
        MvcResult comLogo = comparar(List.of(azul, verde), true, 200);
        BufferedImage marcada = ImageIO.read(new ByteArrayInputStream(comLogo.getResponse().getContentAsByteArray()));
        Retangulo lugarDaLogo = arteSemMoldura(FormatoDaArte.STORIES, 20).elementos().stream()
                .filter(Arte.Logo.class::isInstance).map(e -> ((Arte.Logo) e).lugar()).findFirst().orElseThrow();
        int px = marcada.getRGB(lugarDaLogo.x() + lugarDaLogo.largura() / 2, lugarDaLogo.y() + lugarDaLogo.altura() / 2);
        assertThat((px >> 16) & 0xFF).isGreaterThan(150);
        assertThat(px & 0xFF).isLessThan(80);

        MvcResult todos = postar(List.of(Map.of("fotoIds", List.of(azul, verde))), "TODOS", false, 200);
        assertThat(todos.getResponse().getContentType()).isEqualTo("application/zip");
        assertThat(todos.getResponse().getHeader("Content-Disposition")).contains("comparacao.zip");
        Map<String, byte[]> pacote = lerZip(todos.getResponse().getContentAsByteArray());
        assertThat(pacote).containsOnlyKeys("Quadrado/01-fotos-em-jejum.jpg", "Feed/01-fotos-em-jejum.jpg",
                "Stories/01-fotos-em-jejum.jpg");
        assertThat(JpegSemMetadados.temMetadados(pacote.get("Stories/01-fotos-em-jejum.jpg"))).isFalse();
        assertThat(ImageIO.read(new ByteArrayInputStream(pacote.get("Stories/01-fotos-em-jejum.jpg"))).getHeight()).isEqualTo(1920);
        assertThat(ImageIO.read(new ByteArrayInputStream(pacote.get("Feed/01-fotos-em-jejum.jpg"))).getHeight()).isEqualTo(1350);

        MvcResult pares = postar(List.of(
                Map.of("fotoIds", List.of(azul, verde)),
                Map.of("fotoIds", List.of(UUID.fromString(fotoAnamnese), UUID.fromString(fotoCostas)))), "FEED", false, 200);
        Map<String, byte[]> varias = lerZip(pares.getResponse().getContentAsByteArray());
        assertThat(varias).containsOnlyKeys("Feed/01-fotos-em-jejum.jpg", "Feed/02-costas.jpg");
        BufferedImage costas = ImageIO.read(new ByteArrayInputStream(varias.get("Feed/02-costas.jpg")));
        assertThat(costas.getWidth()).isEqualTo(1080);
        assertThat(costas.getHeight()).isEqualTo(1350);
        var lugares = arteSemMoldura(FormatoDaArte.FEED, 0).lugaresDasFotos();
        int esquerda = costas.getRGB(lugares.get(0).x() + lugares.get(0).largura() / 2, lugares.get(0).y() + 8);
        int direita = costas.getRGB(lugares.get(1).x() + lugares.get(1).largura() / 2, lugares.get(1).y() + 8);
        assertThat((esquerda >> 16) & 0xFF).isLessThan(80);
        assertThat(esquerda & 0xFF).isGreaterThan(150);
        assertThat((direita >> 16) & 0xFF).isGreaterThan(150);
        assertThat(direita & 0xFF).isLessThan(80);
        postar(List.of(Map.of("fotoIds", List.of(azul, verde)), Map.of("fotoIds", List.of(azul))), "STORIES", false, 400);

        MvcResult tres = comparar(List.of(azul, verde, UUID.fromString(fotoAnamnese)), false, 200);
        BufferedImage larga = ImageIO.read(new ByteArrayInputStream(tres.getResponse().getContentAsByteArray()));
        assertThat(larga.getWidth()).isEqualTo(1080);
        assertThat(larga.getHeight()).isEqualTo(1920);

        assertThat(contagem("COMPARACAO_DE_FOTOS_GERADA")).isEqualTo(5);
        assertThat(banco.queryForObject(
                "select count(*) from auditoria where acao = 'COMPARACAO_DE_FOTOS_GERADA' and entidade_id = ?::uuid and resumo = ?",
                Integer.class, aluno, ComparacaoDeFotosService.RESUMO_GERADA)).isEqualTo(5);
        comparar(List.of(azul, pendente), false, 404);
        comparar(List.of(azul), false, 400);
        comparar(List.of(azul, verde, extra), false, 404);
        comparar(List.of(azul, verde, azul, verde, extra), false, 400);

        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", false), 200);
        assertThat(api.get("/aluno/uso-de-imagem", loginAluno, 200).path("autorizadoEm").isNull()).isTrue();
        comparar(List.of(azul, verde), false, 409);
        assertThat(contagem("USO_DE_IMAGEM_REVOGADO")).isEqualTo(1);
        api.put("/aluno/uso-de-imagem", treinador, Map.of("autorizado", true), 403);

        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício Fotos"), 200);
        assertThat(banco.queryForObject("select uso_de_imagem_autorizado_em from aluno where id = ?::uuid", Object.class, aluno)).isNull();
    }

    @Test
    void limiteContaTambemAsTentativasQueFalham() throws Exception {
        List<UUID> inexistentes = List.of(UUID.randomUUID(), UUID.randomUUID());
        // 30 recusadas por falta de autorização do aluno (409) e 30 por foto inexistente (404): todas contam.
        for (int i = 0; i < 30; i++) {
            comparar(inexistentes, false, 409);
        }
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        for (int i = 0; i < 30; i++) {
            comparar(inexistentes, false, 404);
        }
        MvcResult limitada = comparar(inexistentes, false, 429);
        assertThat(limitada.getResponse().getHeader("Retry-After")).isNotNull();
    }

    @Test
    void bancoNaoFicaAbertoEnquantoAFotoEBaixadaDoBucket() throws Exception {
        UUID[] fotos = autorizarEEnviarFotos(2);
        List<Boolean> transacaoAtiva = new CopyOnWriteArrayList<>();
        doAnswer(chamada -> {
            transacaoAtiva.add(TransactionSynchronizationManager.isActualTransactionActive());
            return chamada.callRealMethod();
        }).when(bucket).ler(anyString());

        postar(List.of(Map.of("fotoIds", List.of(fotos[0], fotos[1]))), "TODOS", false, 200);

        assertThat(transacaoAtiva).isNotEmpty().doesNotContain(true);
    }

    @Test
    void auditoriaSoSaiQuandoAImagemFoiGerada() throws Exception {
        UUID[] fotos = autorizarEEnviarFotos(2);
        doThrow(new NaoEncontradoException("Foto não encontrada.")).when(bucket).ler(anyString());
        comparar(List.of(fotos[0], fotos[1]), false, 404);
        assertThat(contagem("COMPARACAO_DE_FOTOS_GERADA")).isZero();

        reset(bucket);
        comparar(List.of(fotos[0], fotos[1]), false, 200);
        assertThat(contagem("COMPARACAO_DE_FOTOS_GERADA")).isEqualTo(1);
    }

    @Test
    void cadaFotoELidaEDecodificadaUmaVezMesmoComTodosOsFormatos() throws Exception {
        UUID[] fotos = autorizarEEnviarFotos(4);
        clearInvocations(bucket);

        MvcResult todos = postar(List.of(Map.of("fotoIds", List.of(fotos[0], fotos[1])),
                Map.of("fotoIds", List.of(fotos[2], fotos[3]))), "TODOS", false, 200);

        verify(bucket, times(4)).ler(anyString());
        assertThat(lerZip(todos.getResponse().getContentAsByteArray())).containsOnlyKeys(
                "Stories/01-fotos-em-jejum.jpg", "Stories/02-fotos-em-jejum.jpg",
                "Feed/01-fotos-em-jejum.jpg", "Feed/02-fotos-em-jejum.jpg",
                "Quadrado/01-fotos-em-jejum.jpg", "Quadrado/02-fotos-em-jejum.jpg");
    }

    @Test
    void fotosDaAnamneseSoComAnamneseLer() throws Exception {
        AnamneseEnviada anamnese = anamneseComFoto();
        UUID deAnamnese = UUID.fromString(anamnese.foto());
        UUID[] fotos = autorizarEEnviarFotos(2);

        var semAnamnese = CatalogoPermissoes.comDependencias(Set.of("ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"));
        assertThat(semAnamnese).doesNotContain("ANAMNESE_LER");
        JsonNode soAtualizacao = membro(semAnamnese);
        JsonNode comAnamnese = membro(CatalogoPermissoes.comDependencias(
                Set.of("ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER", "ANAMNESE_LER")));

        JsonNode linhaSem = api.get("/alunos/" + aluno + "/fotos", soAtualizacao, 200);
        assertThat(linhaSem).hasSize(2);
        assertThat(linhaSem.valueStream().map(n -> n.path("origem").asString())).containsOnly("ATUALIZACAO");
        assertThat(api.get("/alunos/" + aluno + "/fotos", comAnamnese, 200)).hasSize(4);
        assertThat(api.get("/alunos/" + aluno + "/fotos", treinador, 200)).hasSize(4);

        // Sem a permissão a foto da anamnese é "não encontrada", como foto de outro aluno: não revela que existe.
        postarComo(soAtualizacao, List.of(Map.of("fotoIds", List.of(fotos[0], deAnamnese))), "STORIES", 404);
        postarComo(soAtualizacao, List.of(Map.of("fotoIds", List.of(fotos[0], fotos[1]))), "STORIES", 200);
        postarComo(comAnamnese, List.of(Map.of("fotoIds", List.of(fotos[0], deAnamnese))), "STORIES", 200);
        // O aluno continua vendo as próprias fotos de anamnese.
        assertThat(api.get("/aluno/fotos/linha-do-tempo", loginAluno, 200)).hasSize(4);
    }

    @Test
    void ajustesDaoZoomCentroEGiroEmTodosOsFormatos() throws Exception {
        UUID quadros = subir(FotosDeTeste.jpegDeQuadrantes(400, 600));
        UUID azul = subir(FotosDeTeste.jpeg(Color.BLUE));
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", List.of(quadros.toString(), azul.toString())), 200);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        List<Map<String, Object>> par = List.of(Map.of("fotoIds", List.of(quadros, azul)));
        // Sem moldura, no Stories: a primeira foto é 540×1350 a partir de (0, 285); o centro é (270, 960).

        // Zoom 2 com o centro num canto: a janela fica presa dentro da foto e mostra só aquele quadrante.
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 0, 0, 0)), 268, 960)).isEqualTo("vermelho");
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 1, 1, 0)), 268, 960)).isEqualTo("amarelo");
        // Giro horário: em 90 o azul (embaixo à esquerda) vai para cima à esquerda e o vermelho para cima à direita.
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 0, 0, 90)), 268, 960)).isEqualTo("azul");
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 1, 0, 90)), 268, 960)).isEqualTo("vermelho");
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 0, 0, 180)), 268, 960)).isEqualTo("amarelo");
        assertThat(cor(imagem(par, "STORIES", ajuste(quadros, 2, 0, 0, 270)), 268, 960)).isEqualTo("verde");

        // Sem faixa: abaixo de 1 a foto deixaria de cobrir o quadro. O arredondamento do app (folga) passa, sem borda escura.
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(quadros, 0.5, 0, 0.5, 0)), 422)))
                .isEqualTo("ajustes[0].zoom");
        BufferedImage cheia = imagem(par, "STORIES", ajuste(quadros, 1 - 1e-7, 0.5, 0.5, 0));
        for (int[] canto : new int[][] {{2, 287}, {537, 287}, {2, 1632}, {537, 1632}}) {
            assertThat(cor(cheia, canto[0], canto[1])).isNotEqualTo("preto");
        }

        // Todos os formatos: o mesmo ajuste vale em cada um.
        MvcResult todos = postarComAjustes(par, "TODOS", List.of(ajuste(quadros, 2, 1, 1, 0)), 200);
        Map<String, byte[]> pacote = lerZip(todos.getResponse().getContentAsByteArray());
        assertThat(cor(ImageIO.read(new ByteArrayInputStream(pacote.get("Stories/01-fotos-em-jejum.jpg"))), 268, 960)).isEqualTo("amarelo");
        assertThat(cor(ImageIO.read(new ByteArrayInputStream(pacote.get("Feed/01-fotos-em-jejum.jpg"))), 268, 675)).isEqualTo("amarelo");
    }

    @Test
    void verAFotoInteiraMudaOQuadroEPedeFotoDaImagem() throws Exception {
        UUID quadros = subir(FotosDeTeste.jpegDeQuadrantes(400, 600));
        UUID azul = subir(FotosDeTeste.jpeg(Color.BLUE));
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", List.of(quadros.toString(), azul.toString())), 200);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);

        // Com moldura e girada em 90, a foto de 400×600 fica 3:2: o quadro passa a 494×329, em (40, 795). Sem a opção, começaria em 651.
        List<Map<String, Object>> par = List.of(Map.of("fotoIds", List.of(quadros, azul), "fotoInteira", quadros));
        Map<String, Object> comMoldura = new LinkedHashMap<>(corpo(par, "STORIES", List.of(ajuste(quadros, 1, 0.5, 0.5, 90))));
        comMoldura.put("moldura", "ESCURA");
        BufferedImage inteira = ImageIO.read(new ByteArrayInputStream(postarCorpo(comMoldura, 200).getResponse().getContentAsByteArray()));
        // Na Escura do Stories, acima das fotos também é a primeira desfocada: nem o #111111 liso, nem a cor cheia.
        assertThat(maisClaro(inteira, 287, 600)).isBetween(40, 125);
        assertThat(cor(inteira, 163, 877)).isEqualTo("azul");
        assertThat(cor(inteira, 410, 877)).isEqualTo("vermelho");
        // Sem moldura, no Stories: acima das fotos coladas, a primeira foto desfocada e escurecida (nem lisa, nem na cor cheia).
        BufferedImage colada = ImageIO.read(new ByteArrayInputStream(postarCorpo(corpo(
                List.<Map<String, Object>>of(Map.of("fotoIds", List.of(quadros, azul))), "STORIES", List.of()), 200).getResponse().getContentAsByteArray()));
        assertThat(maisClaro(colada, 268, 100)).isBetween(40, 125);

        List<Map<String, Object>> deFora = List.of(Map.of("fotoIds", List.of(quadros, azul), "fotoInteira", UUID.randomUUID()));
        assertThat(campoRecusado(postarComAjustes(deFora, "STORIES", List.of(), 422))).isEqualTo("imagens[0].fotoInteira");
    }

    @Test
    void semAjusteOResultadoEOMesmoDeAntes() throws Exception {
        UUID quadros = subir(FotosDeTeste.jpegDeQuadrantes(400, 600));
        UUID azul = subir(FotosDeTeste.jpeg(Color.BLUE));
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", List.of(quadros.toString(), azul.toString())), 200);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        List<Map<String, Object>> par = List.of(Map.of("fotoIds", List.of(quadros, azul)));

        byte[] semCampo = postar(par, "STORIES", false, 200).getResponse().getContentAsByteArray();
        byte[] vazio = postarComAjustes(par, "STORIES", List.of(), 200).getResponse().getContentAsByteArray();
        assertThat(vazio).isEqualTo(semCampo);
        // Sem ajuste, o recorte central de sempre (código intocado): janela de 240 × 600 px no meio da foto de 400 × 600.
        BufferedImage antes = ImageIO.read(new ByteArrayInputStream(semCampo));
        assertThat(cor(antes, 100, 760)).isEqualTo("vermelho");
        assertThat(cor(antes, 450, 760)).isEqualTo("verde");
        assertThat(cor(antes, 100, 1160)).isEqualTo("azul");

        // O ajuste padrão explícito (zoom 1, centro no meio, sem giro) dá a mesma imagem, a menos do arredondamento.
        BufferedImage padrao = ImageIO.read(new ByteArrayInputStream(
                postarComAjustes(par, "STORIES", List.of(ajuste(quadros, 1, 0.5, 0.5, 0)), 200).getResponse().getContentAsByteArray()));
        assertThat(diferencaMedia(antes, padrao)).isLessThan(3.0);
    }

    @Test
    void ajusteForaDaRegraE422EAsTravasDeSempreContinuam() throws Exception {
        UUID[] fotos = autorizarEEnviarFotos(2);
        List<Map<String, Object>> par = List.of(Map.of("fotoIds", List.of(fotos[0], fotos[1])));

        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 3.5, 0.5, 0.5, 0)), 422))).isEqualTo("ajustes[0].zoom");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 1, 0.5, 0.5, 45)), 422))).isEqualTo("ajustes[0].rotacao");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 1, 1.5, 0.5, 0)), 422))).isEqualTo("ajustes[0].centroX");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 1, 0.5, -0.1, 0)), 422))).isEqualTo("ajustes[0].centroY");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(UUID.randomUUID(), 1, 0.5, 0.5, 0)), 422))).isEqualTo("ajustes[0].fotoId");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES",
                List.of(ajuste(fotos[0], 1, 0.5, 0.5, 0), ajuste(fotos[0], 2, 0.5, 0.5, 0)), 422))).isEqualTo("ajustes[1].fotoId");
        Map<String, Object> semZoom = new LinkedHashMap<>(ajuste(fotos[0], 1, 0.5, 0.5, 0));
        semZoom.remove("zoom");
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(semZoom), 422))).isEqualTo("ajustes[0].zoom");
        // O mínimo é cobrir o quadro, qualquer que seja a foto.
        assertThat(campoRecusado(postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 0.99, 0.5, 0.5, 0)), 422))).isEqualTo("ajustes[0].zoom");
        assertThat(contagem("COMPARACAO_DE_FOTOS_GERADA")).isZero();

        List<Map<String, Object>> valido = List.of(ajuste(fotos[0], 2, 0.5, 0.5, 90));
        // Outra consultoria: 404, mesmo com ajuste válido.
        mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(corpo(par, "STORIES", valido)))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(api.novoTreinador())))
                .andExpect(status().isNotFound());
        // Sem a autorização do aluno: 409, antes de olhar os ajustes (mesmo inválidos).
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", false), 200);
        assertThat(api.ler(postarComAjustes(par, "STORIES", valido, 409)).path("codigo").asString()).isEqualTo("USO_DE_IMAGEM_NAO_AUTORIZADO");
        postarComAjustes(par, "STORIES", List.of(ajuste(fotos[0], 9, 0.5, 0.5, 45)), 409);
    }

    @Test
    void molduraTituloMarcaEEtiquetasNoArquivo() throws Exception {
        AnamneseEnviada anamnese = anamneseComFoto();
        banco.update("update anamnese set enviada_em = now() - interval '10 days' where id = ?::uuid", anamnese.id());
        UUID[] fotos = autorizarEEnviarFotos(1);
        banco.update("update consultoria set nome = 'Equipe Fictícia', cor_primaria = '#0000FF' where id = (select consultoria_id from aluno where id = ?::uuid)", aluno);
        // Invertido: a mais nova à esquerda. "Depois" é mais larga que "Antes", então a etiqueta diz qual data está em cada lado.
        List<UUID> invertido = List.of(fotos[0], UUID.fromString(anamnese.foto()));

        MvcResult r = criar(invertido, "QUADRADO", "MARCA", "10 dias de evolução", 200);
        assertThat(r.getResponse().getHeader("Content-Disposition")).contains("quadrado.jpg");
        byte[] bytes = r.getResponse().getContentAsByteArray();
        assertThat(JpegSemMetadados.temMetadados(bytes)).isFalse();
        BufferedImage imagem = ImageIO.read(new ByteArrayInputStream(bytes));
        assertThat(imagem.getWidth()).isEqualTo(1080);
        assertThat(imagem.getHeight()).isEqualTo(1080);
        assertThat(cor(imagem, 10, 500)).isEqualTo("azul");
        // Título em cima e, sem logo, o nome da consultoria embaixo: letra branca sobre a cor da marca.
        assertThat(brancos(imagem, 64, 24, 952, 108)).isGreaterThan(2000);
        assertThat(brancos(imagem, 240, 984, 600, 76)).isGreaterThan(1000);
        // Etiquetas na cor da moldura, dentro de cada foto: duas 64×64 dão 4:5, 494×617 a partir de y 247 (etiqueta de 267 a 319).
        assertThat(cor(imagem, 40 + 20 + 14, 293)).isEqualTo("azul");
        assertThat(cor(imagem, 546 + 20 + 14, 293)).isEqualTo("azul");
        int depois = FonteDaArte.TEXTO.largura("Depois") * 30 / 1000 + 44;
        assertThat(cor(imagem, 40 + 20 + depois - 8, 293)).isEqualTo("azul");
        assertThat(cor(imagem, 546 + 20 + depois - 2, 293)).isNotEqualTo("azul");

        // A imagem sai do app: nem nome do aluno, nem peso ou medida no título; a mensagem não repete o que veio.
        for (String proibido : List.of("O Fictício em 10 dias", "Menos 8 kg", "Cintura 80cm", "De 80 para 72", "Evolução \uD83D\uDD25", "x".repeat(41))) {
            JsonNode erro = api.ler(criar(invertido, "QUADRADO", "MARCA", proibido, 422));
            assertThat(erro.path("codigo").asString()).isEqualTo("TITULO_INVALIDO");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("titulo");
            assertThat(erro.toString()).doesNotContain(proibido);
        }
        banco.update("update aluno set apelido = 'Tigrão' where id = ?::uuid", aluno);
        assertThat(api.ler(criar(invertido, "QUADRADO", "MARCA", "Evolução do Tigrao", 422)).path("codigo").asString()).isEqualTo("TITULO_INVALIDO");
        // A vaga é a mesma da exportação de posts: sem nenhuma livre, 429; solta, volta a gerar.
        int vagas = VagaDeDesenho.DESENHANDO.drainPermits();
        try {
            assertThat(api.ler(criar(invertido, "QUADRADO", "MARCA", "10 dias de evolução", 429)).path("codigo").asString()).isEqualTo("DESENHO_OCUPADO");
        } finally {
            VagaDeDesenho.DESENHANDO.release(vagas);
        }
        // Sem moldura não há título: nada a recusar.
        criar(invertido, "FEED", null, "Menos 8 kg", 200);

        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", false), 200);
        criar(invertido, "QUADRADO", "MARCA", "10 dias de evolução", 409);
    }

    /**
     * O arquivo gerado é o de {@code paridade-comparacao/}, que o e2e {@code comparacao-de-fotos.spec.ts} compara com a prévia do mesmo
     * pedido: assim a imagem baixada é a da prévia. Mudou o desenho de propósito: rode com {@code COMPARACAO_GRAVAR=1}, olhe as
     * imagens e confira o e2e.
     */
    @Test
    void oArquivoEODaPrevia() throws Exception {
        AnamneseEnviada anamnese = anamneseComFoto(deParidade("antes.jpg"));
        banco.update("update anamnese set enviada_em = now() - interval '40 days' where id = ?::uuid", anamnese.id());
        UUID depois = subir(deParidade("depois.jpg"));
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6, "fotos", List.of(depois.toString())), 200);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        banco.update("update consultoria set nome = 'Equipe Teste', cor_primaria = '#B91C1C' where id = (select consultoria_id from aluno where id = ?::uuid)", aluno);
        enviarLogo(deParidade("logo.png"), false);

        for (JsonNode caso : json.readTree(deParidade("casos.json"))) {
            String nome = caso.path("nome").asString();
            String pedido = json.writeValueAsString(caso.path("pedido"))
                    .replace("\"antes\"", "\"" + anamnese.foto() + "\"").replace("\"depois\"", "\"" + depois + "\"");
            byte[] gerada = mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                            .contentType(MediaType.APPLICATION_JSON).content(pedido).header("X-Treinos-Cliente", "nativo")
                            .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
            if (System.getenv("COMPARACAO_GRAVAR") != null) {
                Files.write(Path.of("src/test/resources/paridade-comparacao", nome + ".jpg"), gerada);
                continue;
            }
            assertThat(diferencaMedia(ImageIO.read(new ByteArrayInputStream(gerada)),
                    ImageIO.read(new ByteArrayInputStream(deParidade(nome + ".jpg"))))).as(nome).isLessThan(1);
        }
    }

    private byte[] deParidade(String arquivo) throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/paridade-comparacao/" + arquivo)) {
            return in.readAllBytes();
        }
    }

    @Test
    void fundoEscuroUsaALogoParaFundoEscuro() throws Exception {
        List<UUID> ids = List.of(autorizarEEnviarFotos(2));
        // Só a de fundo escuro: sem moldura ela vale também.
        enviarLogo(Color.GREEN, true);
        assertThat(corDaLogo(ids, null)).isEqualTo("verde");
        enviarLogo(Color.RED, false);
        assertThat(corDaLogo(ids, null)).isEqualTo("verde");
        assertThat(corDaLogo(ids, "ESCURA")).isEqualTo("verde");
        assertThat(corDaLogo(ids, "CLARA")).isEqualTo("vermelho");
    }

    /** A cor no centro do lugar da logo, no Stories: embaixo das fotos, com e sem moldura. */
    private String corDaLogo(List<UUID> ids, String moldura) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("formato", "STORIES", "comLogo", true,
                "imagens", List.of(Map.of("fotoIds", ids))));
        if (moldura != null) {
            corpo.put("moldura", moldura);
        }
        byte[] bytes = mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(corpo))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        return cor(ImageIO.read(new ByteArrayInputStream(bytes)), 540, 1627);
    }

    private MvcResult criar(List<UUID> ids, String formato, String moldura, String titulo, int esperado) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("formato", formato, "comLogo", moldura != null, "titulo", titulo,
                "etiquetas", true, "imagens", List.of(Map.of("fotoIds", ids))));
        if (moldura != null) {
            corpo.put("moldura", moldura);
        }
        return mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(corpo))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().is(esperado)).andReturn();
    }

    /** O arranjo que o servidor monta para duas fotos quadradas, sem moldura; {@code logo} 0 = sem logo. */
    private static Arte arteSemMoldura(FormatoDaArte formato, int logo) {
        return LayoutDaComparacao.arte(formato, 2, new LayoutDaComparacao.Opcoes(null, null, null, logo > 0, logo, logo,
                "Equipe Fictícia", "#000000", FonteDaArte.PADRAO, 0.8));
    }

    private static int brancos(BufferedImage imagem, int x, int y, int largura, int altura) {
        int n = 0;
        for (int i = x; i < x + largura; i++) {
            for (int j = y; j < y + altura; j++) {
                Color c = new Color(imagem.getRGB(i, j));
                if (c.getRed() > 200 && c.getGreen() > 200 && c.getBlue() > 200) {
                    n++;
                }
            }
        }
        return n;
    }

    private static Map<String, Object> ajuste(UUID fotoId, double zoom, double centroX, double centroY, int rotacao) {
        return Map.of("fotoId", fotoId, "zoom", zoom, "centroX", centroX, "centroY", centroY, "rotacao", rotacao);
    }

    private static Map<String, Object> corpo(List<Map<String, Object>> imagens, String formato, List<Map<String, Object>> ajustes) {
        return Map.of("formato", formato, "comLogo", false, "imagens", imagens, "ajustes", ajustes);
    }

    private MvcResult postarComAjustes(List<Map<String, Object>> imagens, String formato, List<Map<String, Object>> ajustes,
                                       int esperado) throws Exception {
        return postarCorpo(corpo(imagens, formato, ajustes), esperado);
    }

    private MvcResult postarCorpo(Map<String, Object> corpo, int esperado) throws Exception {
        return mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(corpo))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private BufferedImage imagem(List<Map<String, Object>> imagens, String formato, Map<String, Object> ajuste) throws Exception {
        MvcResult r = postarComAjustes(imagens, formato, List.of(ajuste), 200);
        BufferedImage imagem = ImageIO.read(new ByteArrayInputStream(r.getResponse().getContentAsByteArray()));
        assertThat(imagem.getWidth()).isEqualTo(1080);
        return imagem;
    }

    private String campoRecusado(MvcResult r) throws Exception {
        JsonNode erro = api.ler(r);
        assertThat(erro.path("codigo").asString()).isEqualTo("AJUSTE_INVALIDO");
        assertThat(erro.path("fieldErrors")).hasSize(1);
        return erro.path("fieldErrors").get(0).path("field").asString();
    }

    private static int maisClaro(BufferedImage imagem, int x, int y) {
        Color c = new Color(imagem.getRGB(x, y));
        return Math.max(c.getRed(), Math.max(c.getGreen(), c.getBlue()));
    }

    /** Cor dominante do pixel, com a mesma folga dos outros testes (JPEG mexe um pouco nas cores). */
    private static String cor(BufferedImage imagem, int x, int y) {
        Color c = new Color(imagem.getRGB(x, y));
        boolean r = c.getRed() > 150;
        boolean g = c.getGreen() > 150;
        boolean b = c.getBlue() > 150;
        if (c.getRed() < 30 && c.getGreen() < 30 && c.getBlue() < 30) {
            return "preto";
        }
        if (r && !g && c.getBlue() < 80 && c.getGreen() < 80) {
            return "vermelho";
        }
        if (g && !r && c.getRed() < 80 && c.getBlue() < 80) {
            return "verde";
        }
        if (b && c.getRed() < 80 && c.getGreen() < 80) {
            return "azul";
        }
        if (r && g && c.getBlue() < 80) {
            return "amarelo";
        }
        return "outra " + c;
    }

    private static double diferencaMedia(BufferedImage a, BufferedImage b) {
        assertThat(b.getWidth()).isEqualTo(a.getWidth());
        assertThat(b.getHeight()).isEqualTo(a.getHeight());
        long soma = 0;
        for (int y = 0; y < a.getHeight(); y++) {
            for (int x = 0; x < a.getWidth(); x++) {
                Color p = new Color(a.getRGB(x, y));
                Color q = new Color(b.getRGB(x, y));
                soma += Math.abs(p.getRed() - q.getRed()) + Math.abs(p.getGreen() - q.getGreen()) + Math.abs(p.getBlue() - q.getBlue());
            }
        }
        return soma / (3.0 * a.getWidth() * a.getHeight());
    }

    /** Sobe as fotos (uma cor para cada), envia a atualização com elas e liga a autorização de uso do aluno. */
    @Test
    void equipeBaixaEExcluiFotoDoAlunoComPermissaoIsolamentoEAuditoria() throws Exception {
        AnamneseEnviada anamnese = anamneseComFoto();
        UUID foto = subir(FotosDeTeste.jpeg(Color.BLUE));
        String atualizacao = enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", List.of(foto.toString())), 200).path("id").asString();
        String rota = "/alunos/" + aluno + "/fotos/" + foto;
        String rotaDaAnamnese = "/alunos/" + aluno + "/fotos/" + anamnese.foto();

        // O relatório do aluno usa estas rotas (lista, ver na prévia, baixar no PDF): sem a autorização de divulgação, com as
        // permissões da tela de fotos.
        assertThat(api.get("/aluno/uso-de-imagem", loginAluno, 200).path("autorizadoEm").isNull()).isTrue();
        String rotaDeVer = "/atualizacoes/" + atualizacao + "/fotos/" + foto;
        ver(treinador, rotaDeVer, 200);
        ver(api.novoTreinador(), rotaDeVer, 404);
        ver(membro(CatalogoPermissoes.comDependencias(Set.of("ALUNO_LER"))), rotaDeVer, 403);

        MvcResult baixada = baixar(treinador, rota, 200);
        assertThat(baixada.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(baixada.getResponse().getHeader("Cache-Control")).contains("no-store");

        // Outra consultoria e foto pela rota de outro aluno: 404.
        JsonNode outra = api.novoTreinador();
        baixar(outra, rota, 404);
        api.delete(rota, outra, 404);
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        baixar(treinador, "/alunos/" + outroAluno + "/fotos/" + foto, 404);
        api.delete("/alunos/" + outroAluno + "/fotos/" + foto, treinador, 404);

        // Ler basta para baixar; excluir pede a permissão de fotos; sem ANAMNESE_LER a foto da anamnese não existe.
        JsonNode soLeitura = membro(CatalogoPermissoes.comDependencias(Set.of("ATUALIZACAO_LER")));
        baixar(soLeitura, rota, 200);
        api.delete(rota, soLeitura, 403);
        baixar(soLeitura, rotaDaAnamnese, 404);
        JsonNode soFotos = membro(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR")));
        api.delete(rotaDaAnamnese, soFotos, 404);

        // A foto do aluno pede também alterar o módulo de origem: quem vê e não altera leva 403, e um módulo não vale pelo outro.
        api.delete(rota, soFotos, 403);
        api.delete(rota, membro(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR", "ANAMNESE_ALTERAR"))), 403);
        api.delete(rotaDaAnamnese, membro(CatalogoPermissoes.comDependencias(
                Set.of("FOTO_HISTORICA_ALTERAR", "ANAMNESE_LER", "ATUALIZACAO_RESPONDER"))), 403);
        JsonNode exclui = membro(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR", "ATUALIZACAO_RESPONDER")));

        // "Só os próprios alunos": o aluno não é responsabilidade deste membro.
        JsonNode travado = membro(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR")), true);
        baixar(travado, rota, 404);
        api.delete(rota, travado, 404);

        api.delete(rota, exclui, 204);
        assertThat(api.get("/alunos/" + aluno + "/fotos", treinador, 200).valueStream().map(n -> n.path("fotoId").asString()))
                .doesNotContain(foto.toString());
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, foto)).isEqualTo(1);
        api.delete(rota, exclui, 404);
        baixar(treinador, rota, 404);
        api.delete(rotaDaAnamnese, membro(CatalogoPermissoes.comDependencias(
                Set.of("FOTO_HISTORICA_ALTERAR", "ANAMNESE_ALTERAR"))), 204);

        assertThat(contagem("FOTO_BAIXADA")).isEqualTo(2);
        assertThat(contagem("FOTO_EXCLUIDA")).isEqualTo(2);
        // Quem fez fica registrado; o texto é fixo, sem nome de aluno nem de arquivo.
        assertThat(banco.queryForList("select distinct resumo from auditoria where acao in ('FOTO_BAIXADA', 'FOTO_EXCLUIDA') "
                + "and entidade_id = ?::uuid order by resumo", String.class, aluno))
                .containsExactly("Baixou uma foto de evolução do aluno.", "Excluiu uma foto de evolução do aluno.");
        assertThat(banco.queryForObject("select count(distinct usuario_id) from auditoria where acao = 'FOTO_BAIXADA' and entidade_id = ?::uuid",
                Integer.class, aluno)).isEqualTo(2);
    }

    /** A foto sai por outra transação entre a leitura e o UPDATE: 404, sem segunda auditoria nem segunda remoção na fila. */
    @Test
    void exclusaoAoMesmoTempoNaoAuditaDuasVezes() throws Exception {
        UUID foto = subir(FotosDeTeste.jpeg(Color.BLUE));
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6, "fotos", List.of(foto.toString())), 200);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor(); var conexao = dataSource.getConnection()) {
            conexao.setAutoCommit(false);
            int pidDestaConexao;
            try (var st = conexao.createStatement(); var rs = st.executeQuery("select pg_backend_pid()")) {
                rs.next();
                pidDestaConexao = rs.getInt(1);
            }
            try (var update = conexao.prepareStatement("update atualizacao_foto set removida_em = now() where id = ?")) {
                update.setObject(1, foto);
                update.executeUpdate();
            }
            var exclusao = executor.submit(() -> api.delete("/alunos/" + aluno + "/fotos/" + foto, treinador, 404));
            long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
            while (banco.queryForObject("select count(*) from pg_stat_activity where wait_event_type = 'Lock' and ? = any(pg_blocking_pids(pid))",
                    Integer.class, pidDestaConexao) == 0) {
                assertThat(System.nanoTime()).as("a exclusão precisa esperar a outra transação").isLessThan(limite);
                Thread.sleep(50);
            }
            conexao.commit();
            exclusao.get(30, TimeUnit.SECONDS);
        }
        assertThat(contagem("FOTO_EXCLUIDA")).isZero();
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, foto)).isZero();
    }

    private void ver(JsonNode login, String rota, int esperado) throws Exception {
        mvc.perform(get(rota).header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado));
    }

    private MvcResult baixar(JsonNode login, String rota, int esperado) throws Exception {
        return mvc.perform(post(rota + "/download").header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private UUID[] autorizarEEnviarFotos(int quantidade) throws Exception {
        Color[] cores = {Color.BLUE, Color.GREEN, Color.YELLOW, Color.MAGENTA, Color.PINK, Color.GRAY};
        UUID[] ids = new UUID[quantidade];
        for (int i = 0; i < quantidade; i++) {
            ids[i] = subir(FotosDeTeste.jpeg(cores[i]));
        }
        enviar(Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6,
                "fotos", java.util.Arrays.stream(ids).map(UUID::toString).toList()), 200);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);
        return ids;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        return membro(permissoes, false);
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int contagem(String acao) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?::uuid", Integer.class, acao, aluno);
    }

    private MvcResult comparar(List<UUID> ids, boolean comLogo, int esperado) throws Exception {
        return postar(List.of(Map.of("fotoIds", ids)), "STORIES", comLogo, esperado);
    }

    private MvcResult postar(List<Map<String, Object>> imagens, String formato, boolean comLogo, int esperado) throws Exception {
        return postarComo(treinador, imagens, formato, comLogo, esperado);
    }

    private MvcResult postarComo(JsonNode login, List<Map<String, Object>> imagens, String formato, int esperado) throws Exception {
        return postarComo(login, imagens, formato, false, esperado);
    }

    private MvcResult postarComo(JsonNode login, List<Map<String, Object>> imagens, String formato, boolean comLogo,
                                 int esperado) throws Exception {
        return mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("formato", formato, "comLogo", comLogo, "imagens", imagens)))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private static Map<String, byte[]> lerZip(byte[] bytes) throws Exception {
        Map<String, byte[]> entradas = new LinkedHashMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            var entrada = zip.getNextEntry();
            while (entrada != null) {
                entradas.put(entrada.getName(), zip.readAllBytes());
                entrada = zip.getNextEntry();
            }
        }
        return entradas;
    }

    private void enviarLogo() throws Exception {
        enviarLogo(Color.RED, false);
    }

    private void enviarLogo(Color cor, boolean escura) throws Exception {
        BufferedImage png = new BufferedImage(20, 20, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = png.createGraphics();
        g.setColor(cor);
        g.fillRect(0, 0, 20, 20);
        g.dispose();
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(png, "png", saida);
        enviarLogo(saida.toByteArray(), escura);
    }

    private void enviarLogo(byte[] png, boolean escura) throws Exception {
        mvc.perform(multipart(HttpMethod.PUT, "/consultoria/marca/logo")
                        .file(new MockMultipartFile("arquivo", "logo.png", "image/png", png))
                        .param("escura", String.valueOf(escura))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk());
    }

    private String publicarPasta(LocalDate fim) throws Exception {
        String nova = api.post("/alunos/" + aluno + "/pastas", treinador,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        JsonNode criado = api.post("/alunos/" + aluno + "/planos-treino", treinador,
                Map.of("titulo", "Treino fictício", "pastaId", nova), 200);
        String id = criado.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Treino fictício", ApiDeTeste.treino().conteudo(), criado.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", treinador,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        return nova;
    }

    private UUID subir(byte[] bytes) throws Exception {
        MvcResult r = mvc.perform(multipart("/aluno/fotos")
                        .file(new MockMultipartFile("arquivo", "q.jpg", "image/jpeg", bytes))
                        .param("pastaId", pasta)
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginAluno)))
                .andExpect(status().isOk()).andReturn();
        return UUID.fromString(api.ler(r).path("id").asString());
    }

    private JsonNode enviar(Map<String, Object> respostas, int esperado) throws Exception {
        JsonNode atual = api.get("/aluno/atualizacao", loginAluno, 200);
        return api.post("/aluno/atualizacao/enviar", loginAluno, Map.of("pastaId", atual.path("pastaId").asString(),
                "questionarioVersaoId", atual.path("questionarioVersaoId").asString(), "respostas", respostas), esperado);
    }

    private record AnamneseEnviada(String id, String foto, String outra) {
    }

    private AnamneseEnviada anamneseComFoto() throws Exception {
        return anamneseComFoto(FotosDeTeste.jpeg(Color.CYAN));
    }

    private AnamneseEnviada anamneseComFoto(byte[] primeira) throws Exception {
        JsonNode q = api.post("/questionarios", treinador, Map.of("nome", "Com fotos", "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", "Com fotos");
        corpo.put("conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(Map.of("uid", "s1", "titulo", "A",
                "perguntas", List.of(Map.of("id", "fotos", "tipo", "FOTOS", "rotulo", "Foto de costas", "obrigatoria", true, "max", 2))))));
        corpo.put("versao", q.path("versao").asLong());
        JsonNode salvo = api.put("/questionarios/" + q.path("id").asString(), treinador, corpo, 200);
        JsonNode publicado = api.post("/questionarios/" + q.path("id").asString() + "/publicar", treinador,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);
        JsonNode a = api.post("/alunos/" + aluno + "/anamneses", treinador, Map.of("questionarioId", publicado.path("id").asString()), 200).path("anamnese");
        MvcResult r = mvc.perform(multipart("/aluno/fotos")
                        .file(new MockMultipartFile("arquivo", "q.jpg", "image/jpeg", primeira))
                        .param("anamneseId", a.path("id").asString())
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginAluno)))
                .andExpect(status().isOk()).andReturn();
        String foto = api.ler(r).path("id").asString();
        MvcResult segunda = mvc.perform(multipart("/aluno/fotos")
                        .file(new MockMultipartFile("arquivo", "q.jpg", "image/jpeg", FotosDeTeste.jpeg(Color.ORANGE)))
                        .param("anamneseId", a.path("id").asString())
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginAluno)))
                .andExpect(status().isOk()).andReturn();
        String outra = api.ler(segunda).path("id").asString();
        api.post("/aluno/anamnese/" + a.path("id").asString() + "/enviar", loginAluno,
                Map.of("questionarioVersaoId", a.path("questionarioVersaoId").asString(), "respostas", Map.of("fotos", List.of(foto, outra))), 200);
        return new AnamneseEnviada(a.path("id").asString(), foto, outra);
    }
}
