package br.com.treinos.api.comunidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.fotos.FotosDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Mural da equipe (22/12): tipos repetidos, ordem, recorte por instante ({@code ate}, {@code desde}, {@code lidoEm}), medida das
 * fotos e foto reduzida, com o isolamento de sempre. Só dados fictícios.
 */
@AutoConfigureMockMvc
class MuralDaEquipeIntegrationTest extends AbstractIntegrationTest {

    private static final String MURAL = "/comunidade/mural";
    private static final String DO_ALUNO = "/aluno/comunidade/mural";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- ajudantes ----

    private String postar(String tipo, String texto) throws Exception {
        return api.post(MURAL, admin, Map.of("tipo", tipo, "texto", texto), 200).get("id").asString();
    }

    private static List<String> ids(JsonNode pagina) {
        List<String> r = new ArrayList<>();
        pagina.get("content").forEach(p -> r.add(p.get("id").asString()));
        return r;
    }

    private void criadoEm(String post, String instante) {
        jdbc.update("update comunidade_mural_post set criado_em = ?::timestamptz where id = ?::uuid", instante, post);
    }

    private byte[] baixar(String caminho, JsonNode login, int esperado) throws Exception {
        var r = mvc.perform(get(caminho).header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
        if (esperado == 200) {
            assertThat(r.getResponse().getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        }
        return r.getResponse().getContentAsByteArray();
    }

    private String enviarFoto(int largura, int altura) throws Exception {
        return enviarFoto(FotosDeTeste.jpegDeQuadrantes(largura, altura));
    }

    private String enviarFoto(byte[] jpeg) throws Exception {
        var arquivo = new MockMultipartFile("arquivo", "foto.jpg", "image/jpeg", jpeg);
        return api.ler(mvc.perform(multipart(MURAL + "/fotos").file(arquivo).header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isOk()).andReturn()).get("id").asString();
    }

    private static BufferedImage imagem(byte[] jpeg) throws Exception {
        return ImageIO.read(new ByteArrayInputStream(jpeg));
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** O mesmo JPEG com a última varredura repetida: segue válido, mas cada repetição custa uma passada na decodificação. */
    private static byte[] comVarreduras(byte[] jpeg, int vezes) {
        int sos = jpeg.length - 2;
        while (jpeg[sos] != (byte) 0xFF || jpeg[sos + 1] != (byte) 0xDA) {
            sos--;
        }
        var saida = new ByteArrayOutputStream();
        saida.write(jpeg, 0, jpeg.length - 2);
        for (int i = 0; i < vezes; i++) {
            saida.write(jpeg, sos, jpeg.length - 2 - sos);
        }
        saida.write(jpeg, jpeg.length - 2, 2);
        return saida.toByteArray();
    }

    // ---- filtros, ordem e páginas ----

    @Test
    void tipoRepetidoValeTodosEDesconhecidoOuOrdemDesconhecidaDa400() throws Exception {
        String aviso = postar("AVISO", "Aviso fictício");
        String conversa = postar("CONVERSA", "Conversa fictícia");
        String duvida = postar("DUVIDA", "Dúvida fictícia");

        JsonNode dois = api.get(MURAL + "?tipo=CONVERSA&tipo=DUVIDA", admin, 200);
        assertThat(ids(dois)).containsExactly(duvida, conversa);
        assertThat(dois.get("totalElements").asInt()).isEqualTo(2);
        assertThat(ids(api.get(MURAL + "?tipo=AVISO", admin, 200))).containsExactly(aviso);
        assertThat(ids(api.get(MURAL, admin, 200))).containsExactly(aviso, duvida, conversa);

        for (String ruim : List.of("?tipo=CONVERSA&tipo=NADA", "?ordem=NADA")) {
            assertThat(api.get(MURAL + ruim, admin, 400).get("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        }
        api.get(MURAL + "?ate=ontem", admin, 400);
    }

    @Test
    void reacoesOrdenaPeloTotalSemPrivilegioDoFixadoERecentesMantemOFixadoNoTopo() throws Exception {
        String aviso = postar("AVISO", "Aviso fictício");
        String duas = postar("CONVERSA", "Duas reações");
        String uma = postar("CONVERSA", "Uma reação");
        String nenhuma = postar("CONVERSA", "Sem reação");
        api.put(MURAL + "/" + duas + "/reacoes/CURTIR", admin, null, 204);
        api.put(MURAL + "/" + duas + "/reacoes/FOGO", admin, null, 204);
        api.put(MURAL + "/" + uma + "/reacoes/CURTIR", admin, null, 204);

        JsonNode porReacoes = api.get(MURAL + "?ordem=REACOES", admin, 200);
        assertThat(ids(porReacoes)).containsExactly(duas, uma, nenhuma, aviso);
        assertThat(porReacoes.get("totalElements").asInt()).isEqualTo(4);
        assertThat(ids(api.get(MURAL + "?ordem=REACOES&tamanho=2&pagina=1", admin, 200))).containsExactly(nenhuma, aviso);
        assertThat(ids(api.get(MURAL + "?ordem=RECENTES", admin, 200))).containsExactly(aviso, nenhuma, uma, duas);
    }

    @Test
    void ateCongelaAsPaginasEDesdeContaAsNovasComEmpateDesfeitoPeloId() throws Exception {
        List<String> antigas = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            antigas.add(postar("CONVERSA", "Antiga " + i));
        }
        // Mesmo instante: a ordem entre elas é a do id, decrescente.
        antigas.forEach(p -> criadoEm(p, "2026-01-01T12:00:00Z"));
        List<String> esperada = antigas.stream().sorted((a, b) -> b.compareTo(a)).toList();

        JsonNode primeira = api.get(MURAL + "?tamanho=2", admin, 200);
        String lidoEm = primeira.get("lidoEm").asString();
        assertThat(Instant.parse(lidoEm)).isAfter(Instant.parse("2026-01-01T12:00:00Z"));
        String nova = postar("CONVERSA", "Chegou depois");

        List<String> lidas = new ArrayList<>(ids(primeira));
        lidas.addAll(ids(api.get(MURAL + "?tamanho=2&pagina=1&ate=" + lidoEm, admin, 200)));
        assertThat(lidas).containsExactlyElementsOf(esperada);

        JsonNode novas = api.get(MURAL + "?tamanho=1&desde=" + lidoEm, admin, 200);
        assertThat(novas.get("totalElements").asInt()).isEqualTo(1);
        assertThat(ids(novas)).containsExactly(nova);
        // As bordas: ate inclui o instante, desde exclui.
        assertThat(api.get(MURAL + "?ate=2026-01-01T12:00:00Z", admin, 200).get("totalElements").asInt()).isEqualTo(4);
        assertThat(api.get(MURAL + "?desde=2026-01-01T12:00:00Z", admin, 200).get("totalElements").asInt()).isEqualTo(1);
    }

    @Test
    void outraConsultoriaNaoEntraEmNenhumFiltroEOAlunoNaoUsaARotaDaEquipe() throws Exception {
        postar("CONVERSA", "Só desta consultoria");
        JsonNode outro = api.novoTreinador();
        for (String consulta : List.of("", "?ordem=REACOES", "?tipo=CONVERSA&tipo=AVISO", "?desde=2020-01-01T00:00:00Z")) {
            JsonNode pagina = api.get(MURAL + consulta, outro, 200);
            assertThat(pagina.get("content")).isEmpty();
            assertThat(pagina.get("totalElements").asInt()).isZero();
        }
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Ana Fictícia"));
        api.get(MURAL + "?ordem=REACOES", aluno, 403);
        // O que o app do aluno usa continua igual, sem lidoEm.
        JsonNode doAluno = api.get(DO_ALUNO + "?tipo=CONVERSA", aluno, 200);
        assertThat(doAluno.get("totalElements").asInt()).isEqualTo(1);
        assertThat(doAluno.has("lidoEm")).isFalse();
    }

    @Test
    void paginaEnormeDevolveListaVaziaNasDuasRotas() throws Exception {
        postar("CONVERSA", "Uma só");
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Ana Fictícia"));
        String consulta = "?pagina=" + Integer.MAX_VALUE + "&tamanho=50";
        for (JsonNode pagina : List.of(api.get(MURAL + consulta, admin, 200), api.get(MURAL + consulta + "&ordem=REACOES", admin, 200),
                api.get(DO_ALUNO + consulta, aluno, 200))) {
            assertThat(pagina.get("content")).isEmpty();
        }
    }

    // ---- fotos ----

    @Test
    void medidaDaFotoVaiNoPostENaListaEAAntigaFicaNula() throws Exception {
        String larga = enviarFoto(1600, 900);
        String alta = enviarFoto(600, 800);
        JsonNode post = api.post(MURAL, admin, Map.of("texto", "Com fotos", "fotoIds", List.of(larga, alta)), 200);
        JsonNode medidas = post.get("medidasDasFotos");
        assertThat(medidas.get(0).get("id").asString()).isEqualTo(larga);
        assertThat(medidas.get(0).get("largura").asInt()).isEqualTo(1600);
        assertThat(medidas.get(0).get("altura").asInt()).isEqualTo(900);
        assertThat(medidas.get(1).get("altura").asInt()).isEqualTo(800);
        assertThat(api.get(MURAL, admin, 200).get("content").get(0).get("medidasDasFotos")).isEqualTo(medidas);

        jdbc.update("update comunidade_mural_foto set largura = null, altura = null where id = ?::uuid", larga);
        JsonNode antiga = api.get(MURAL, admin, 200).get("content").get(0).get("medidasDasFotos").get(0);
        assertThat(antiga.get("id").asString()).isEqualTo(larga);
        assertThat(antiga.get("largura").isNull()).isTrue();
        assertThat(antiga.get("altura").isNull()).isTrue();
    }

    @Test
    void fotoReduzidaSoNasTresLargurasSemAmpliarComAMesmaAutorizacaoDoOriginal() throws Exception {
        String id = enviarFoto(1600, 900);
        api.post(MURAL, admin, Map.of("texto", "Com foto", "fotoIds", List.of(id)), 200);
        String rota = MURAL + "/fotos/" + id;
        byte[] original = baixar(rota, admin, 200);
        assertThat(imagem(original).getWidth()).isEqualTo(1600);
        for (int[] medida : new int[][] {{480, 270}, {800, 450}, {1200, 675}}) {
            BufferedImage reduzida = imagem(baixar(rota + "?largura=" + medida[0], admin, 200));
            assertThat(reduzida.getWidth()).isEqualTo(medida[0]);
            assertThat(reduzida.getHeight()).isEqualTo(medida[1]);
        }
        String pequena = enviarFoto(300, 200);
        assertThat(baixar(MURAL + "/fotos/" + pequena + "?largura=480", admin, 200)).isEqualTo(baixar(MURAL + "/fotos/" + pequena, admin, 200));
        baixar(rota + "?largura=481", admin, 400);
        baixar(rota + "?largura=abc", admin, 400);

        JsonNode outro = api.novoTreinador();
        baixar(rota + "?largura=480", outro, 404);
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Ana Fictícia"));
        baixar(rota + "?largura=480", aluno, 403);
        baixar(rota + "?largura=480", membro(Set.of("ALUNO_LER")), 403);
    }

    @Test
    void fotoReduzidaNaRotaDoAlunoSemSairDaConsultoria() throws Exception {
        String id = enviarFoto(1600, 900);
        api.post(MURAL, admin, Map.of("texto", "Com foto", "fotoIds", List.of(id)), 200);
        String rota = DO_ALUNO + "/fotos/" + id;
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Ana Fictícia"));
        assertThat(imagem(baixar(rota, aluno, 200)).getWidth()).isEqualTo(1600);
        assertThat(imagem(baixar(rota + "?largura=480", aluno, 200)).getWidth()).isEqualTo(480);
        baixar(rota + "?largura=481", aluno, 400);

        JsonNode outro = api.novoTreinador();
        baixar(rota + "?largura=480", api.convidarEEntrar(outro, api.criarAluno(outro, "Caio Fictício")), 404);
    }

    @Test
    void alunoDeOutroGrupoNaoVeOPostNemAFoto() throws Exception {
        String pod = api.post("/comunidade/pods", admin, Map.of("nome", "Turma fictícia"), 200).get("id").asString();
        JsonNode aluno = api.convidarEEntrar(admin, api.criarAluno(admin, "Beto Fictício"));
        String id = enviarFoto(600, 800);
        api.post(MURAL, admin, Map.of("texto", "Só do grupo", "fotoIds", List.of(id), "podId", pod), 200);

        api.get(DO_ALUNO + "?podId=" + pod, aluno, 404);
        assertThat(api.get(DO_ALUNO, aluno, 200).get("content")).isEmpty();
        baixar(DO_ALUNO + "/fotos/" + id, aluno, 404);
        baixar(DO_ALUNO + "/fotos/" + id + "?largura=480", aluno, 404);
        assertThat(imagem(baixar(MURAL + "/fotos/" + id + "?largura=480", admin, 200)).getWidth()).isEqualTo(480);
    }

    @Test
    void jpegComVarredurasDemaisVaiNoOriginalSemDecodificar() throws Exception {
        byte[] progressivo = FotosDeTeste.jpeg(Color.BLUE, 800, true);
        String comum = MURAL + "/fotos/" + enviarFoto(progressivo);
        assertThat(imagem(baixar(comum + "?largura=480", admin, 200)).getWidth()).isEqualTo(480);

        String pesado = MURAL + "/fotos/" + enviarFoto(comVarreduras(progressivo, 40));
        assertThat(baixar(pesado + "?largura=480", admin, 200)).isEqualTo(baixar(pesado, admin, 200));
    }

    @Test
    void semVagaOuInterrompidoVaiNoOriginal() throws Exception {
        String rota = MURAL + "/fotos/" + enviarFoto(800, 600);
        byte[] original = baixar(rota, admin, 200);
        int vagas = JpegDoMural.REDUZINDO.drainPermits();
        try {
            assertThat(baixar(rota + "?largura=480", admin, 200)).isEqualTo(original);
        } finally {
            JpegDoMural.REDUZINDO.release(vagas);
        }
        Thread.currentThread().interrupt();
        assertThat(JpegDoMural.reduzir(original, 480)).isEqualTo(original);
        assertThat(Thread.interrupted()).isTrue();
        assertThat(imagem(baixar(rota + "?largura=480", admin, 200)).getWidth()).isEqualTo(480);
    }

    @Test
    void comLarguraAPendenteSoAbreParaQuemEnviouEADePostRemovidoNao() throws Exception {
        String id = enviarFoto(800, 600);
        String rota = MURAL + "/fotos/" + id + "?largura=480";
        assertThat(imagem(baixar(rota, admin, 200)).getWidth()).isEqualTo(480);
        baixar(rota, membro(Set.of("TREINO_LER", "COMUNIDADE_MODERAR")), 404);

        String post = api.post(MURAL, admin, Map.of("texto", "Com foto", "fotoIds", List.of(id)), 200).get("id").asString();
        baixar(rota, admin, 200);
        api.delete(MURAL + "/" + post, admin, 204);
        baixar(rota, admin, 404);
    }
}
