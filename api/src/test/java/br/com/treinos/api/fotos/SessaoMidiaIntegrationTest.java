package br.com.treinos.api.fotos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.fotos.SessaoMidiaDeTeste.Cenario;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.apagar;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.caminho;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.chave;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.enviarFoto;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.ler;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.naoEVideo;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.videoDeMentira;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Fotos e vídeo do treino concluído contra o MinIO de teste (o vídeo sobe de verdade pela URL pré-assinada, como o app fará).
 * Só dados fictícios (quadrados coloridos e bytes zerados); as consultas diretas filtram pelo id do próprio teste.
 */
@AutoConfigureMockMvc
class SessaoMidiaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private FotosManutencao manutencao;
    @Autowired private SessaoMidiaManutencao limpeza;
    @Autowired private SessaoMidiaService servico;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private SessaoMidiaRepository repositorioDeMidias;
    @Autowired private FotoRemocaoRepositorio filaDeRemocao;
    @Autowired private FotosProperties propriedadesDasFotos;
    @Autowired private SessaoMidiaProperties limitesDaMidia;
    @Autowired private AlunoRepository alunos;
    @Autowired private SessaoConcluidaRepository sessoes;
    @Autowired private ArmazenamentoDeFotos bucket;

    private ApiDeTeste api;
    private Cenario a;
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        a = SessaoMidiaDeTeste.novo(api, banco);
    }

    // ---- apoio ----

    private byte[] jpeg() {
        return FotosDeTeste.jpeg(Color.RED);
    }

    private String base(Cenario c) {
        return "/aluno/sessoes-concluidas/" + c.sessaoId() + "/midias";
    }

    private JsonNode foto(Cenario c, UUID midia, byte[] bytes, int esperado) throws Exception {
        return api.ler(enviarFoto(mvc, c.login(), c.sessaoId(), midia, bytes, esperado));
    }

    private JsonNode iniciar(Cenario c, UUID midia, long tamanho, String contentType, int duracao, int esperado) throws Exception {
        return api.post(caminho(c.sessaoId(), midia) + "/video/iniciar", c.login(),
                Map.of("tamanho", tamanho, "contentType", contentType, "duracaoSegundos", duracao), esperado);
    }

    private JsonNode confirmar(Cenario c, UUID midia, int esperado) throws Exception {
        return api.post(caminho(c.sessaoId(), midia) + "/video/confirmar", c.login(), null, esperado);
    }

    /** O que o app faz com a resposta do iniciar: PUT na URL, com os cabeçalhos devolvidos e o arquivo inteiro. */
    private HttpResponse<String> enviarAoBucket(JsonNode iniciado, byte[] corpo) throws Exception {
        HttpRequest.Builder pedido = HttpRequest.newBuilder(URI.create(iniciado.path("urlPut").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(corpo));
        iniciado.path("cabecalhos").properties().forEach(e -> pedido.header(e.getKey(), e.getValue().asString()));
        return http.send(pedido.build(), HttpResponse.BodyHandlers.ofString());
    }

    /** Recusa do bucket pode chegar como resposta 4xx ou como conexão cortada antes de o corpo acabar; as duas contam como recusa. */
    private int statusDoEnvioComOutroTamanho(JsonNode iniciado, int tamanho) {
        try {
            return enviarAoBucket(iniciado, videoDeMentira(tamanho)).statusCode();
        } catch (java.io.IOException cortada) {
            return 599;
        } catch (Exception outra) {
            throw new IllegalStateException(outra);
        }
    }

    private JsonNode videoPronto(Cenario c, UUID midia, int tamanho, int duracao) throws Exception {
        JsonNode iniciado = iniciar(c, midia, tamanho, "video/mp4", duracao, 200);
        assertThat(enviarAoBucket(iniciado, videoDeMentira(tamanho)).statusCode()).isEqualTo(200);
        return confirmar(c, midia, 200);
    }

    private int linhas(UUID midia) {
        return banco.queryForObject("select count(*) from sessao_midia where id = ?", Integer.class, midia);
    }

    private int linhasDaSessao(Cenario c) {
        return banco.queryForObject("select count(*) from sessao_midia where sessao_concluida_id = ?", Integer.class, c.sessaoId());
    }

    private String situacao(UUID midia) {
        return banco.queryForObject("select situacao from sessao_midia where id = ?", String.class, midia);
    }

    private boolean apagada(UUID midia) {
        return banco.queryForObject("select apagada_em is not null from sessao_midia where id = ?", Boolean.class, midia);
    }

    /** O item só passa pela fila depois do prazo da URL de envio. */
    private boolean adiada(UUID objeto) {
        return banco.queryForObject("select proxima_tentativa > now() + interval '15 minutes' from foto_remocao where objeto = ?",
                Boolean.class, objeto);
    }

    private int naFila(UUID objeto) {
        return banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, objeto);
    }

    /** A fila é de todos os testes; deixa o objeto desta vez vencido e roda o job até ele sair (o lote é de 50). */
    private void esvaziarAte(UUID objeto) {
        banco.update("update foto_remocao set proxima_tentativa = now() - interval '1 second' where objeto = ?", objeto);
        for (int i = 0; i < 20 && naFila(objeto) > 0; i++) {
            manutencao.esvaziarFila();
        }
    }

    // ---- foto ----

    @Test
    void fotoSobeSemMetadadosEOsDoisLadosLeemSoPelaApi() throws Exception {
        UUID m = UUID.randomUUID();
        JsonNode criada = foto(a, m, FotosDeTeste.comMetadados(jpeg()), 200);
        assertThat(criada.path("id").asString()).isEqualTo(m.toString());
        assertThat(criada.path("tipo").asString()).isEqualTo("FOTO");
        assertThat(criada.path("ordem").asInt()).isZero();
        assertThat(criada.path("tamanho").asInt()).isPositive();

        // O bucket guarda o JPEG reescrito, sem EXIF nem comentário nem o nome do arquivo, em treino/<id>.jpg, só UUIDs.
        byte[] guardado = MinioDeTeste.ler(chave(a.consultoriaId(), m, "jpg"));
        assertThat(JpegSemMetadados.temMetadados(guardado)).isFalse();
        assertThat(FotosDeTeste.contem(guardado, FotosDeTeste.MARCA_EXIF)).isFalse();
        assertThat(FotosDeTeste.contem(guardado, "qualquer-nome")).isFalse();
        assertThat(guardado).hasSize(criada.path("tamanho").asInt());
        assertThat(situacao(m)).isEqualTo("OK");

        // O aluno vê a lista (sem chave de objeto) e os bytes, sem cache.
        MvcResult lista = ler(mvc, base(a), a.login(), 200);
        JsonNode midias = api.ler(lista).path("midias");
        assertThat(midias).hasSize(1);
        assertThat(midias.get(0).path("id").asString()).isEqualTo(m.toString());
        assertThat(midias.get(0).path("duracaoSegundos").isNull()).isTrue();
        assertThat(lista.getResponse().getContentAsString()).doesNotContain("consultorias/").doesNotContain("objeto");
        MvcResult arquivo = ler(mvc, caminho(a.sessaoId(), m) + "/arquivo", a.login(), 200);
        assertThat(arquivo.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(arquivo.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(arquivo.getResponse().getContentAsByteArray()).isEqualTo(guardado);

        // O treinador da consultoria lê os mesmos dois.
        String doTreinador = "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias";
        assertThat(api.get(doTreinador, a.treinador(), 200).path("midias")).hasSize(1);
        MvcResult paraOTreinador = ler(mvc, doTreinador + "/" + m + "/arquivo", a.treinador(), 200);
        assertThat(paraOTreinador.getResponse().getContentAsByteArray()).isEqualTo(guardado);
        // Foto não tem link.
        ler(mvc, caminho(a.sessaoId(), m) + "/link", a.login(), 404);
        ler(mvc, doTreinador + "/" + m + "/link", a.treinador(), 404);
    }

    /** O videoId do exercício aparece na URL de quem assiste: como mídia de aluno, a fila de remoção apagaria o vídeo junto. */
    @Test
    void videoDeExercicioNaoServeDeIdDeMidiaDoAluno() throws Exception {
        String exercicio = api.post("/exercicios", a.treinador(), Map.of("nome", "Exercício fictício com vídeo", "modalidade", "LIVRE"),
                200).get("id").asString();
        UUID video = UUID.fromString(api.post("/exercicios/" + exercicio + "/video/iniciar", a.treinador(),
                Map.of("tamanho", 1000, "contentType", "video/mp4", "duracaoSegundos", 5), 200).path("videoId").asString());
        foto(a, video, jpeg(), 404);
        iniciar(a, video, 1000, "video/mp4", 5, 404);
        assertThat(linhas(video)).isZero();
    }

    @Test
    void jpegInvalidoEGrandeDemaisSaoRecusadosESemLinha() throws Exception {
        UUID ruim = UUID.randomUUID();
        JsonNode erro = foto(a, ruim, "isto não é uma imagem".getBytes(java.nio.charset.StandardCharsets.UTF_8), 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("FOTO_INVALIDA");
        UUID grande = UUID.randomUUID();
        assertThat(foto(a, grande, FotosDeTeste.engordado(jpeg(), 1_000_001), 422).path("codigo").asString())
                .isEqualTo("FOTO_GRANDE_DEMAIS");
        assertThat(linhas(ruim) + linhas(grande)).isZero();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), ruim, "jpg"))).isFalse();
    }

    @Test
    void quintaFotoDoTreinoERecusadaComTextoFixo() throws Exception {
        for (int i = 0; i < 4; i++) {
            assertThat(foto(a, UUID.randomUUID(), jpeg(), 200).path("ordem").asInt()).isEqualTo(i);
        }
        UUID quinta = UUID.randomUUID();
        JsonNode erro = foto(a, quinta, jpeg(), 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("MIDIA_LIMITE");
        assertThat(erro.path("message").asString()).doesNotContain(quinta.toString()).doesNotContain("consultorias/");
        assertThat(linhas(quinta)).isZero();
        assertThat(linhasDaSessao(a)).isEqualTo(4);
        // Apagar uma abre vaga, e a posição nova nunca repete a de quem ficou.
        JsonNode lista = api.get(base(a), a.login(), 200).path("midias");
        apagar(mvc, caminho(a.sessaoId(), UUID.fromString(lista.get(1).path("id").asString())), a.login(), 204);
        assertThat(foto(a, quinta, jpeg(), 200).path("ordem").asInt()).isEqualTo(4);
    }

    @Test
    void reenviarAFotoComOMesmoIdNaoDuplicaEIdDeOutroTreinoOuAlunoDa404SemVazar() throws Exception {
        UUID m = UUID.randomUUID();
        JsonNode primeira = foto(a, m, jpeg(), 200);
        JsonNode repetida = foto(a, m, jpeg(), 200);
        assertThat(repetida).isEqualTo(primeira);
        assertThat(linhas(m)).isEqualTo(1);

        // Outro treino do mesmo aluno, outro aluno da mesma consultoria e outra consultoria: o id já usado não vaza (404).
        Cenario outroTreino = SessaoMidiaDeTeste.concluir(api, a, LocalDate.now(Fuso.BRASILIA).minusDays(1), true);
        assertThat(foto(outroTreino, m, jpeg(), 404).path("codigo").asString()).isNotEqualTo("MIDIA_EM_USO");
        Cenario outroAluno = SessaoMidiaDeTeste.novoAluno(api, banco, a.treinador());
        foto(outroAluno, m, jpeg(), 404);
        Cenario outraConsultoria = SessaoMidiaDeTeste.novo(api, banco);
        foto(outraConsultoria, m, jpeg(), 404);
        assertThat(banco.queryForObject("select aluno_id from sessao_midia where id = ?", UUID.class, m)).isEqualTo(a.alunoId());
        assertThat(linhas(m)).isEqualTo(1);
    }

    /** Foto de atualização do aluno pelo caminho de verdade: o id é gerado pelo servidor e o objeto vai a {@code fotos/<id>.jpg}. */
    private UUID fotoDeAtualizacao(Cenario c) throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        String pasta = api.post("/alunos/" + c.alunoId() + "/pastas", c.treinador(), Map.of("titulo", "Pasta fictícia",
                "inicio", hoje.minusDays(5), "fim", hoje.plusDays(5)), 200).get("id").asString();
        MvcResult r = mvc.perform(multipart("/aluno/fotos")
                        .file(new MockMultipartFile("arquivo", "q.jpg", "image/jpeg", FotosDeTeste.jpeg(Color.BLUE)))
                        .param("pastaId", pasta)
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(c.login())))
                .andExpect(status().isOk()).andReturn();
        return UUID.fromString(api.ler(r).path("id").asString());
    }

    @Test
    void idDeFotoDeAtualizacaoNaoViraMidiaDoTreinoEAFotoContinuaNoBucket() throws Exception {
        // Ataque: o aluno conhece o id da própria foto de evolução e tenta criar uma mídia do treino com ele para, ao descartá-la, a
        // fila de remoção (que só guarda o id) apagar também fotos/<id>.jpg.
        UUID alvo = fotoDeAtualizacao(a);
        String chaveDaFoto = ChaveDeFoto.de(a.consultoriaId(), alvo);
        assertThat(MinioDeTeste.existe(chaveDaFoto)).isTrue();

        // Vídeo e foto com esse id: o mesmo 404 do id de outra consultoria, sem citar o id, sem linha nem item na fila.
        JsonNode recusa = iniciar(a, alvo, 1024, "video/mp4", 5, 404);
        assertThat(recusa.path("message").asString()).doesNotContain(alvo.toString()).doesNotContain("consultorias/");
        foto(a, alvo, jpeg(), 404);
        confirmar(a, alvo, 404);
        apagar(mvc, caminho(a.sessaoId(), alvo), a.login(), 204);
        assertThat(linhas(alvo)).isZero();
        assertThat(naFila(alvo)).isZero();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), alvo, "jpg"))).isFalse();

        // O job da fila roda e a foto de evolução continua: linha não removida e objeto no bucket.
        manutencao.esvaziarFila();
        assertThat(banco.queryForObject("select count(*) from atualizacao_foto where id = ? and removida_em is null",
                Integer.class, alvo)).isEqualTo(1);
        assertThat(MinioDeTeste.existe(chaveDaFoto)).isTrue();

        // O id de uma foto de outra consultoria também é recusado (a linha da fila é única por id, sem a consultoria).
        Cenario outraConsultoria = SessaoMidiaDeTeste.novo(api, banco);
        iniciar(outraConsultoria, alvo, 1024, "video/mp4", 5, 404);
        foto(outraConsultoria, alvo, jpeg(), 404);
        assertThat(linhas(alvo)).isZero();
        assertThat(naFila(alvo)).isZero();
    }

    @Test
    void treinoDeOutroAlunoReabertoOuInexistenteDa404() throws Exception {
        Cenario outroAluno = SessaoMidiaDeTeste.novoAluno(api, banco, a.treinador());
        UUID m = UUID.randomUUID();
        // O outro aluno não anexa nem lista no treino de A.
        enviarFoto(mvc, outroAluno.login(), a.sessaoId(), m, jpeg(), 404);
        ler(mvc, base(a), outroAluno.login(), 404);
        // Treino que não existe e treino reaberto (concluida = false) não aceitam mídia.
        enviarFoto(mvc, a.login(), UUID.randomUUID(), m, jpeg(), 404);
        Cenario reaberto = SessaoMidiaDeTeste.concluir(api, a, LocalDate.now(Fuso.BRASILIA).minusDays(2), false);
        foto(reaberto, m, jpeg(), 404);
        api.post(caminho(reaberto.sessaoId(), m) + "/video/iniciar", a.login(),
                Map.of("tamanho", 1000, "contentType", "video/mp4", "duracaoSegundos", 5), 404);
        assertThat(linhas(m)).isZero();
        // O papel certo em cada rota: treinador não usa a rota do aluno e o aluno não usa a do treinador.
        ler(mvc, base(a), a.treinador(), 403);
        ler(mvc, "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias", a.login(), 403);
    }

    @Test
    void outraConsultoriaEOutroAlunoNaoLeemAMidia() throws Exception {
        UUID m = UUID.randomUUID();
        foto(a, m, jpeg(), 200);
        Cenario outraConsultoria = SessaoMidiaDeTeste.novo(api, banco);
        String doTreinador = "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias";
        api.get(doTreinador, outraConsultoria.treinador(), 404);
        ler(mvc, doTreinador + "/" + m + "/arquivo", outraConsultoria.treinador(), 404);
        ler(mvc, doTreinador + "/" + m + "/link", outraConsultoria.treinador(), 404);

        Cenario outroAluno = SessaoMidiaDeTeste.novoAluno(api, banco, a.treinador());
        ler(mvc, caminho(a.sessaoId(), m) + "/arquivo", outroAluno.login(), 404);
        // Com o id certo e o treino dele, também não: a mídia é de A.
        ler(mvc, caminho(outroAluno.sessaoId(), m) + "/arquivo", outroAluno.login(), 404);
        // Apagar o que não é dele responde igual a apagar o que não existe e não mexe em nada.
        apagar(mvc, caminho(a.sessaoId(), m), outroAluno.login(), 204);
        apagar(mvc, caminho(outroAluno.sessaoId(), m), outroAluno.login(), 204);
        apagar(mvc, caminho(a.sessaoId(), m), outraConsultoria.login(), 204);
        apagar(mvc, caminho(outraConsultoria.sessaoId(), m), outraConsultoria.login(), 204);
        assertThat(linhas(m)).isEqualTo(1);
        assertThat(naFila(m)).isZero();
    }

    @Test
    void equipeSemAlunoSensivelLerNaoListaNemAbreAFotoDoTreinoEComElaAbre() throws Exception {
        UUID m = UUID.randomUUID();
        foto(a, m, jpeg(), 200);
        String doTreinador = "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias";
        // Foto e vídeo podem mostrar o corpo do aluno: a mesma permissão sensível das fotos da atualização.
        JsonNode semSensivel = membro(a, java.util.Set.of("REGISTRO_LER", "ALUNO_LER"));
        assertThat(ler(mvc, doTreinador, semSensivel, 403).getResponse().getContentAsString()).doesNotContain(m.toString());
        assertThat(ler(mvc, doTreinador + "/" + m + "/arquivo", semSensivel, 403).getResponse().getContentAsByteArray()).doesNotContain((byte) 0xFF);
        ler(mvc, doTreinador + "/" + m + "/link", semSensivel, 403);
        // Só a sensível, sem REGISTRO_LER, também não.
        ler(mvc, doTreinador, membro(a, java.util.Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), 403);
        // Com as duas, lê.
        JsonNode comSensivel = membro(a, java.util.Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER"));
        assertThat(api.get(doTreinador, comSensivel, 200).path("midias")).hasSize(1);
        ler(mvc, doTreinador + "/" + m + "/arquivo", comSensivel, 200);
    }

    /** Membro da equipe da consultoria do cenário com um perfil só com estas permissões. */
    private JsonNode membro(Cenario c, java.util.Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", c.treinador(), Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", c.treinador(),
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void limiteDiarioProprioDoAlunoContaTudoDeHoje() throws Exception {
        for (int i = 0; i < SessaoMidiaProperties.POR_DIA_PADRAO; i++) {
            banco.update("insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, "
                    + "content_type, duracao_segundos, situacao, objeto_chave) values (?, ?, ?, ?, 'VIDEO', ?, 1, 'video/mp4', 1, 'OK', 'x')",
                    UUID.randomUUID(), a.consultoriaId(), a.alunoId(), a.sessaoId(), i);
        }
        UUID m = UUID.randomUUID();
        assertThat(foto(a, m, jpeg(), 422).path("codigo").asString()).isEqualTo("MIDIA_LIMITE_DIARIO");
        assertThat(iniciar(a, UUID.randomUUID(), 1000, "video/mp4", 5, 422).path("codigo").asString())
                .isIn("MIDIA_LIMITE_DIARIO", "MIDIA_LIMITE");
        assertThat(linhas(m)).isZero();
    }

    // ---- vídeo ----

    @Test
    void videoSobePelaUrlAssinadaESoViraOkDepoisDeConfirmado() throws Exception {
        UUID v = UUID.randomUUID();
        byte[] arquivo = videoDeMentira(4096);
        JsonNode iniciado = iniciar(a, v, 4096, "video/mp4", 12, 200);
        assertThat(iniciado.path("urlPut").asString()).startsWith("http").contains(v.toString());
        assertThat(iniciado.path("cabecalhos").path("Content-Type").asString()).isEqualTo("video/mp4");
        // A URL de envio vale 5 min (depois do OK o servidor não confere o conteúdo de novo).
        assertThat(java.time.Instant.parse(iniciado.path("expiraEm").asString()))
                .isBefore(java.time.Instant.now().plus(VideoCurto.VALIDADE_DO_ENVIO).plusSeconds(5))
                .isAfter(java.time.Instant.now().plusSeconds(60));
        assertThat(VideoCurto.VALIDADE_DO_ENVIO).isEqualTo(java.time.Duration.ofMinutes(5));
        assertThat(situacao(v)).isEqualTo("PENDENTE");

        // Pendente não aparece na lista nem tem link.
        assertThat(api.get(base(a), a.login(), 200).path("midias")).isEmpty();
        ler(mvc, caminho(a.sessaoId(), v) + "/link", a.login(), 404);

        // O tamanho vai assinado: outro tamanho não passa (e nada fica no bucket).
        assertThat(statusDoEnvioComOutroTamanho(iniciado, 4097)).isGreaterThanOrEqualTo(400);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
        assertThat(enviarAoBucket(iniciado, arquivo).statusCode()).isEqualTo(200);

        JsonNode pronto = confirmar(a, v, 200);
        assertThat(pronto.path("id").asString()).isEqualTo(v.toString());
        assertThat(pronto.path("tipo").asString()).isEqualTo("VIDEO");
        assertThat(pronto.path("ordem").asInt()).isZero();
        assertThat(pronto.path("tamanho").asInt()).isEqualTo(4096);
        assertThat(pronto.path("duracaoSegundos").asInt()).isEqualTo(12);
        assertThat(situacao(v)).isEqualTo("OK");
        assertThat(confirmar(a, v, 200)).isEqualTo(pronto);

        JsonNode midias = api.get(base(a), a.login(), 200).path("midias");
        assertThat(midias).hasSize(1);
        assertThat(midias.get(0).path("duracaoSegundos").asInt()).isEqualTo(12);

        // Vídeo não sai pelo arquivo; sai por um link de leitura curta, sem cache, que serve o mesmo arquivo.
        ler(mvc, caminho(a.sessaoId(), v) + "/arquivo", a.login(), 404);
        MvcResult link = ler(mvc, caminho(a.sessaoId(), v) + "/link", a.login(), 200);
        assertThat(link.getResponse().getHeader("Cache-Control")).contains("no-store");
        JsonNode corpoDoLink = api.ler(link);
        assertThat(corpoDoLink.path("expiraEm").asString()).isNotBlank();
        HttpResponse<byte[]> baixado = http.send(HttpRequest.newBuilder(URI.create(corpoDoLink.path("url").asString())).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(baixado.statusCode()).isEqualTo(200);
        assertThat(baixado.body()).isEqualTo(arquivo);

        // O treinador da consultoria também ganha link; de outra consultoria, 404.
        String doTreinador = "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias/" + v;
        assertThat(api.ler(ler(mvc, doTreinador + "/link", a.treinador(), 200)).path("url").asString()).startsWith("http");
        // Da equipe sem ALUNO_SENSIVEL_LER (decisão de 30/11): 403 e nenhuma URL no corpo.
        MvcResult semSensivel = ler(mvc, doTreinador + "/link", membro(a, java.util.Set.of("REGISTRO_LER", "ALUNO_LER")), 403);
        assertThat(semSensivel.getResponse().getContentAsString()).doesNotContain("\"url\"").doesNotContain("X-Amz").contains("PERMISSAO_NEGADA");
        ler(mvc, doTreinador + "/arquivo", a.treinador(), 404);
        ler(mvc, doTreinador + "/link", SessaoMidiaDeTeste.novo(api, banco).treinador(), 404);
    }

    @Test
    void videoForaDosLimitesEhRecusadoSemLinha() throws Exception {
        UUID v = UUID.randomUUID();
        int maximo = VideoCurto.BYTES_MAXIMO;
        assertThat(iniciar(a, v, maximo + 1L, "video/mp4", 10, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(iniciar(a, v, 0, "video/mp4", 10, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(iniciar(a, v, 1000, "video/mp4", 31, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(iniciar(a, v, 1000, "video/mp4", 0, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(iniciar(a, v, 1000, "video/x-msvideo", 10, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(linhas(v)).isZero();
        // Nos limites exatos passa: 25 MB e 30 s, e o mov do iPhone.
        assertThat(iniciar(a, v, maximo, "video/mp4", 30, 200).path("urlPut").asString()).isNotBlank();
        assertThat(iniciar(a, v, 1, "video/quicktime", 1, 200).path("cabecalhos").path("Content-Type").asString())
                .isEqualTo("video/quicktime");
    }

    @Test
    void arquivoQueNaoEMp4NaoViraOkELinhaEObjetoSaem() throws Exception {
        UUID v = UUID.randomUUID();
        JsonNode iniciado = iniciar(a, v, 2048, "video/mp4", 5, 200);
        assertThat(enviarAoBucket(iniciado, naoEVideo(2048)).statusCode()).isEqualTo(200);
        assertThat(confirmar(a, v, 422).path("codigo").asString()).isEqualTo("MIDIA_INVALIDA");
        assertThat(linhas(v)).isZero();
        assertThat(naFila(v)).isEqualTo(1);
        esvaziarAte(v);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
    }

    @Test
    void confirmarSemTerEnviadoDa409ApagaALinhaEPermiteComecarDeNovo() throws Exception {
        UUID v = UUID.randomUUID();
        iniciar(a, v, 2048, "video/mp4", 5, 200);
        JsonNode erro = confirmar(a, v, 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("MIDIA_NAO_ENVIADA");
        assertThat(erro.path("message").asString()).doesNotContain(v.toString()).doesNotContain("consultorias/");
        assertThat(linhas(v)).isZero();
        assertThat(naFila(v)).isEqualTo(1);
        // A mesma id pode tentar de novo, do começo; id de outro aluno ou treino não confirma o que não é dele.
        JsonNode outra = iniciar(a, v, 2048, "video/mp4", 5, 200);
        assertThat(enviarAoBucket(outra, videoDeMentira(2048)).statusCode()).isEqualTo(200);
        Cenario outroAluno = SessaoMidiaDeTeste.novoAluno(api, banco, a.treinador());
        api.post(caminho(outroAluno.sessaoId(), v) + "/video/confirmar", outroAluno.login(), null, 404);
        assertThat(confirmar(a, v, 200).path("tipo").asString()).isEqualTo("VIDEO");
        // O item deixado pela primeira tentativa não apaga o vídeo que agora está pronto.
        esvaziarAte(v);
        assertThat(naFila(v)).isZero();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isTrue();
    }

    @Test
    void soUmVideoPorTreinoEUmPendenteAntigoCedeLugarAoNovo() throws Exception {
        UUID primeiro = UUID.randomUUID();
        videoPronto(a, primeiro, 1024, 8);
        JsonNode recusa = iniciar(a, UUID.randomUUID(), 1024, "video/mp4", 8, 422);
        assertThat(recusa.path("codigo").asString()).isEqualTo("MIDIA_LIMITE");
        assertThat(situacao(primeiro)).isEqualTo("OK");

        // Em outro treino, o envio que o aparelho largou no meio sai quando começa outro.
        Cenario b = SessaoMidiaDeTeste.concluir(api, a, LocalDate.now(Fuso.BRASILIA).minusDays(1), true);
        UUID largado = UUID.randomUUID();
        UUID novo = UUID.randomUUID();
        iniciar(b, largado, 1024, "video/mp4", 8, 200);
        iniciar(b, novo, 1024, "video/mp4", 8, 200);
        assertThat(linhas(largado)).isZero();
        assertThat(naFila(largado)).isEqualTo(1);
        assertThat(adiada(largado)).isTrue();
        assertThat(situacao(novo)).isEqualTo("PENDENTE");
        // Id de foto reaproveitado como vídeo (e o contrário) é recusado.
        UUID f = UUID.randomUUID();
        foto(b, f, jpeg(), 200);
        assertThat(iniciar(b, f, 1024, "video/mp4", 8, 409).path("codigo").asString()).isEqualTo("MIDIA_EM_USO");
        assertThat(iniciar(b, primeiro, 1024, "video/mp4", 8, 404).path("codigo").asString()).isNotEqualTo("MIDIA_EM_USO");
    }

    // ---- remoção ----

    @Test
    void apagarERepetirEIdempotenteELimpaOsObjetosPelaFila() throws Exception {
        UUID f = UUID.randomUUID();
        UUID v = UUID.randomUUID();
        foto(a, f, jpeg(), 200);
        videoPronto(a, v, 1024, 5);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isTrue();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isTrue();

        apagar(mvc, caminho(a.sessaoId(), f), a.login(), 204);
        apagar(mvc, caminho(a.sessaoId(), f), a.login(), 204);
        apagar(mvc, caminho(a.sessaoId(), v), a.login(), 204);
        apagar(mvc, caminho(a.sessaoId(), UUID.randomUUID()), a.login(), 204);
        assertThat(apagada(f)).isTrue();
        assertThat(apagada(v)).isTrue();
        assertThat(naFila(f)).isEqualTo(1);
        assertThat(naFila(v)).isEqualTo(1);
        // Os objetos saem na hora; o do vídeo passa de novo pela fila depois que a URL de envio vence.
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
        assertThat(adiada(f)).isFalse();
        assertThat(adiada(v)).isTrue();
        assertThat(api.get(base(a), a.login(), 200).path("midias")).isEmpty();
        ler(mvc, caminho(a.sessaoId(), f) + "/arquivo", a.login(), 404);
        // O treinador com a tela aberta antes do apagamento: o que ele pedir depois é 404, nunca um endereço assinado.
        String doTreinador = "/alunos/" + a.alunoId() + "/sessoes-concluidas/" + a.sessaoId() + "/midias/";
        ler(mvc, doTreinador + f + "/arquivo", a.treinador(), 404);
        ler(mvc, doTreinador + v + "/link", a.treinador(), 404);

        // A fila das fotos apaga os dois tipos de objeto da mídia do treino.
        esvaziarAte(f);
        esvaziarAte(v);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
    }

    @Test
    void reenviarAFotoDeUmIdApagadoRespondeSucessoSemGravarNada() throws Exception {
        UUID f = UUID.randomUUID();
        JsonNode primeira = foto(a, f, jpeg(), 200);
        apagar(mvc, caminho(a.sessaoId(), f), a.login(), 204);
        esvaziarAte(f);

        assertThat(foto(a, f, jpeg(), 200)).isEqualTo(primeira);

        assertThat(apagada(f)).isTrue();
        assertThat(naFila(f)).isZero();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(api.get(base(a), a.login(), 200).path("midias")).isEmpty();

        // De outra consultoria o mesmo id é inexistente: apagar não mexe e enviar dá 404 sem gravar.
        Cenario b = SessaoMidiaDeTeste.novo(api, banco);
        apagar(mvc, caminho(b.sessaoId(), f), b.login(), 204);
        foto(b, f, jpeg(), 404);
        assertThat(apagada(f)).isTrue();
        assertThat(MinioDeTeste.existe(chave(b.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(api.get(base(b), b.login(), 200).path("midias")).isEmpty();
    }

    @Test
    void reenviarOVideoDeUmIdApagadoFechaSemUrlESemGravarELiberaOutroVideo() throws Exception {
        UUID v = UUID.randomUUID();
        JsonNode iniciado = iniciar(a, v, 1024, "video/mp4", 5, 200);
        assertThat(enviarAoBucket(iniciado, videoDeMentira(1024)).statusCode()).isEqualTo(200);
        JsonNode pronto = confirmar(a, v, 200);
        apagar(mvc, caminho(a.sessaoId(), v), a.login(), 204);
        esvaziarAte(v);

        JsonNode recusa = iniciar(a, v, 1024, "video/mp4", 5, 409);
        assertThat(recusa.path("codigo").asString()).isEqualTo("MIDIA_EM_USO");
        assertThat(recusa.has("urlPut")).isFalse();
        assertThat(confirmar(a, v, 200)).isEqualTo(pronto);

        // Os bytes que chegarem pela URL antiga, ainda válida, saem no confirmar.
        assertThat(enviarAoBucket(iniciado, videoDeMentira(1024)).statusCode()).isEqualTo(200);
        confirmar(a, v, 200);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
        assertThat(apagada(v)).isTrue();
        assertThat(api.get(base(a), a.login(), 200).path("midias")).isEmpty();

        // A apagada não ocupa a vaga do vídeo, e começar outro não tira a marca dela.
        videoPronto(a, UUID.randomUUID(), 1024, 5);
        assertThat(apagada(v)).isTrue();
    }

    @Test
    void apagadaLiberaAVagaDoTreinoMasContaNoLimiteDoDia() throws Exception {
        UUID primeira = UUID.randomUUID();
        foto(a, primeira, jpeg(), 200);
        for (int i = 0; i < 3; i++) {
            foto(a, UUID.randomUUID(), jpeg(), 200);
        }
        foto(a, UUID.randomUUID(), jpeg(), 422);
        apagar(mvc, caminho(a.sessaoId(), primeira), a.login(), 204);
        foto(a, UUID.randomUUID(), jpeg(), 200);

        Cenario b = SessaoMidiaDeTeste.novo(api, banco);
        for (int i = 0; i < SessaoMidiaProperties.POR_DIA_PADRAO; i++) {
            inserirApagada(b, "OK", "now()");
        }
        assertThat(foto(b, UUID.randomUUID(), jpeg(), 422).path("codigo").asString()).isEqualTo("MIDIA_LIMITE_DIARIO");
    }

    @Test
    void doisEnviosDoMesmoIdNaoTiramOObjetoDaMidiaPronta() throws Exception {
        var eu = new UsuarioAutenticado(UUID.randomUUID(), a.consultoriaId(), "ALUNO", a.alunoId());
        // O segundo envio roda inteiro enquanto o primeiro grava: num caso o primeiro falha, no outro o segundo.
        for (boolean oPrimeiroFalha : new boolean[] {true, false}) {
            UUID f = UUID.randomUUID();
            var gravacoes = new java.util.concurrent.atomic.AtomicInteger();
            var fabrica = new DefaultListableBeanFactory();
            var noMeio = new SessaoMidiaService(repositorioDeMidias, filaDeRemocao, fabrica.getBeanProvider(ArmazenamentoDeFotos.class),
                    propriedadesDasFotos, limitesDaMidia, alunos, sessoes, transacoes);
            Runnable subir = () -> TenantContext.executarComo(a.consultoriaId(), () -> noMeio.subirFoto(eu, a.sessaoId(), f, jpeg()));
            fabrica.registerSingleton("dois-envios", new ArmazenamentoDeFotos() {
                @Override public void gravar(String chave, byte[] jpeg) {
                    boolean primeiro = gravacoes.incrementAndGet() == 1;
                    if (primeiro && oPrimeiroFalha) {
                        subir.run();
                    } else if (primeiro) {
                        assertThatThrownBy(subir::run).isInstanceOf(FotoException.class);
                    }
                    if (primeiro == oPrimeiroFalha) {
                        throw new IllegalStateException("fora do ar");
                    }
                    bucket.gravar(chave, jpeg);
                }
                @Override public byte[] ler(String chave) { return bucket.ler(chave); }
                @Override public void apagar(String chave) { bucket.apagar(chave); }
            });

            assertThatThrownBy(subir::run).isInstanceOf(FotoException.class);

            if (oPrimeiroFalha) {
                assertThat(situacao(f)).isEqualTo("OK");
                assertThat(naFila(f)).isZero();
            } else {
                // A linha saiu com a falha: nada fica no bucket e a nova tentativa vale, mesmo com o item ainda na fila.
                assertThat(linhas(f)).isZero();
                assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
                foto(a, f, jpeg(), 200);
                esvaziarAte(f);
                assertThat(naFila(f)).isZero();
            }
            assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isTrue();
        }
    }

    @Test
    void apagarEnquantoAFotoSobeNaoDeixaAMidiaNemOObjeto() throws Exception {
        var eu = new UsuarioAutenticado(UUID.randomUUID(), a.consultoriaId(), "ALUNO", a.alunoId());
        for (boolean falha : new boolean[] {false, true}) {
            UUID f = UUID.randomUUID();
            var fabrica = new DefaultListableBeanFactory();
            fabrica.registerSingleton("apaga-no-meio", new ArmazenamentoDeFotos() {
                @Override public void gravar(String chave, byte[] jpeg) {
                    servico.apagar(eu, a.sessaoId(), f);
                    bucket.gravar(chave, jpeg);
                    if (falha) {
                        throw new IllegalStateException("fora do ar");
                    }
                }
                @Override public byte[] ler(String chave) { return bucket.ler(chave); }
                @Override public void apagar(String chave) { bucket.apagar(chave); }
            });
            var noMeio = new SessaoMidiaService(repositorioDeMidias, filaDeRemocao, fabrica.getBeanProvider(ArmazenamentoDeFotos.class),
                    propriedadesDasFotos, limitesDaMidia, alunos, sessoes, transacoes);
            Runnable subir = () -> TenantContext.executarComo(a.consultoriaId(), () -> noMeio.subirFoto(eu, a.sessaoId(), f, jpeg()));

            if (falha) {
                assertThatThrownBy(subir::run).isInstanceOf(FotoException.class);
                esvaziarAte(f);
            } else {
                subir.run();
            }

            assertThat(apagada(f)).isTrue();
            assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        }
    }

    /** Roda {@code apagarTodasDoAluno} como o chamador (anonimização) faz: sob o tenant dado, numa transação. */
    private void limparAluno(SessaoMidiaService quem, UUID tenant, UUID consultoriaPedida, UUID aluno) {
        TransactionTemplate transacao = new TransactionTemplate(transacoes);
        TenantContext.executarComo(tenant, () -> transacao.execute(s -> {
            quem.apagarTodasDoAluno(consultoriaPedida, aluno);
            return null;
        }));
    }

    @Test
    void limpezaDoAlunoApagaLinhasEObjetosNaHoraSemTocarNosOutros() throws Exception {
        Cenario outroAluno = SessaoMidiaDeTeste.novoAluno(api, banco, a.treinador());
        UUID f = UUID.randomUUID();
        UUID v = UUID.randomUUID();
        UUID deOutro = UUID.randomUUID();
        foto(a, f, jpeg(), 200);
        videoPronto(a, v, 1024, 5);
        foto(outroAluno, deOutro, jpeg(), 200);
        UUID jaApagada = inserirApagada(a, "OK", "now()");

        limparAluno(servico, a.consultoriaId(), a.consultoriaId(), a.alunoId());
        assertThat(linhas(f) + linhas(v) + linhas(jaApagada)).isZero();
        // Depois do commit o servidor já apaga os objetos e tira da fila.
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
        assertThat(adiada(v)).isTrue();
        esvaziarAte(f);
        esvaziarAte(v);
        assertThat(naFila(f) + naFila(v)).isZero();
        // O outro aluno (mesma consultoria) fica como estava.
        assertThat(linhas(deOutro)).isEqualTo(1);
        assertThat(naFila(deOutro)).isZero();
        assertThat(MinioDeTeste.existe(chave(outroAluno.consultoriaId(), deOutro, "jpg"))).isTrue();
    }

    @Test
    void limpezaDeUmaConsultoriaNuncaTocaNaMidiaDeOutra() throws Exception {
        Cenario c = SessaoMidiaDeTeste.novo(api, banco);
        UUID fa = UUID.randomUUID();
        UUID va = UUID.randomUUID();
        UUID fc = UUID.randomUUID();
        UUID vc = UUID.randomUUID();
        foto(a, fa, jpeg(), 200);
        videoPronto(a, va, 1024, 5);
        foto(c, fc, jpeg(), 200);
        videoPronto(c, vc, 1024, 5);

        // O aluno de A, pedido sob o tenant de C ou com a consultoria de C no parâmetro: não apaga nada.
        limparAluno(servico, c.consultoriaId(), c.consultoriaId(), a.alunoId());
        limparAluno(servico, a.consultoriaId(), c.consultoriaId(), a.alunoId());
        assertThat(linhas(fa) + linhas(va) + linhas(fc) + linhas(vc)).isEqualTo(4);
        // O aluno de C, pedido sob o tenant de A: também não.
        limparAluno(servico, a.consultoriaId(), a.consultoriaId(), c.alunoId());
        assertThat(linhas(fc) + linhas(vc)).isEqualTo(2);

        // Limpa só A: C continua inteira, linhas e objetos.
        limparAluno(servico, a.consultoriaId(), a.consultoriaId(), a.alunoId());
        assertThat(linhas(fa) + linhas(va)).isZero();
        assertThat(linhas(fc) + linhas(vc)).isEqualTo(2);
        assertThat(naFila(fc) + naFila(vc)).isZero();
        assertThat(MinioDeTeste.existe(chave(c.consultoriaId(), fc, "jpg"))).isTrue();
        assertThat(MinioDeTeste.existe(chave(c.consultoriaId(), vc, "mp4"))).isTrue();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), fa, "jpg"))).isFalse();
    }

    @Test
    void armazenamentoForaDoArNaoTravaALimpezaOObjetoFicaNaFilaEOJobApagaDepoisDoReparo() throws Exception {
        UUID f = UUID.randomUUID();
        UUID v = UUID.randomUUID();
        foto(a, f, jpeg(), 200);
        videoPronto(a, v, 1024, 5);

        var fabrica = new DefaultListableBeanFactory();
        fabrica.registerSingleton("fora-do-ar", new ArmazenamentoDeFotos() {
            @Override public void gravar(String chave, byte[] jpeg) { throw new IllegalStateException("fora do ar"); }
            @Override public byte[] ler(String chave) { throw new IllegalStateException("fora do ar"); }
            @Override public void apagar(String chave) { throw new IllegalStateException("fora do ar"); }
        });
        var comFalha = new SessaoMidiaService(repositorioDeMidias, filaDeRemocao, fabrica.getBeanProvider(ArmazenamentoDeFotos.class),
                propriedadesDasFotos, limitesDaMidia, alunos, sessoes, transacoes);
        limparAluno(comFalha, a.consultoriaId(), a.consultoriaId(), a.alunoId());

        // A operação do chamador concluiu: as linhas saíram, os objetos continuam no bucket e na fila.
        assertThat(linhas(f) + linhas(v)).isZero();
        assertThat(naFila(f)).isEqualTo(1);
        assertThat(naFila(v)).isEqualTo(1);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isTrue();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isTrue();

        // Armazenamento de volta: o job da fila refaz a tentativa e apaga os dois.
        esvaziarAte(f);
        esvaziarAte(v);
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), f, "jpg"))).isFalse();
        assertThat(MinioDeTeste.existe(chave(a.consultoriaId(), v, "mp4"))).isFalse();
    }

    @Test
    void manutencaoLimpaPendenteComMaisDeUmaHoraDeTodasAsConsultoriasEDeixaAsRecentesEAsProntas() throws Exception {
        Cenario c = SessaoMidiaDeTeste.novo(api, banco);
        UUID velha = inserir(a, "PENDENTE", "now() - interval '2 hours'");
        UUID recente = inserir(a, "PENDENTE", "now() - interval '10 minutes'");
        UUID pronta = inserir(a, "OK", "now() - interval '5 hours'");
        UUID velhaDeC = inserir(c, "PENDENTE", "now() - interval '3 hours'");
        UUID apagada = inserirApagada(a, "PENDENTE", "now() - interval '5 hours'");
        // O job é global por natureza: varre cada consultoria, uma por vez, sob o tenant dela.
        assertThat(limpeza.limparPendentes()).isGreaterThanOrEqualTo(2);
        assertThat(linhas(velha) + linhas(velhaDeC)).isZero();
        assertThat(naFila(velha)).isEqualTo(1);
        assertThat(naFila(velhaDeC)).isEqualTo(1);
        assertThat(linhas(recente)).isEqualTo(1);
        assertThat(linhas(pronta)).isEqualTo(1);
        assertThat(linhas(apagada)).isEqualTo(1);
        // Quem terminou ou foi apagado depois da leitura do job não sai.
        for (UUID fica : new UUID[] {pronta, apagada}) {
            int sairam = TenantContext.executarComo(a.consultoriaId(), () -> new TransactionTemplate(transacoes)
                    .execute(s -> repositorioDeMidias.apagarSePendente(a.consultoriaId(), fica)));
            assertThat(sairam).isZero();
        }
        // A fila guarda a consultoria certa de cada uma.
        assertThat(banco.queryForObject("select consultoria_id from foto_remocao where objeto = ?", UUID.class, velha))
                .isEqualTo(a.consultoriaId());
        assertThat(banco.queryForObject("select consultoria_id from foto_remocao where objeto = ?", UUID.class, velhaDeC))
                .isEqualTo(c.consultoriaId());
    }

    private UUID inserir(Cenario c, String situacao, String criadoEm) {
        UUID id = UUID.randomUUID();
        banco.update("insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, content_type, "
                + "duracao_segundos, situacao, objeto_chave, criado_em) values (?, ?, ?, ?, 'VIDEO', 9, 1, 'video/mp4', 1, ?, 'x', "
                + criadoEm + ")", id, c.consultoriaId(), c.alunoId(), c.sessaoId(), situacao);
        return id;
    }

    private UUID inserirApagada(Cenario c, String situacao, String criadoEm) {
        UUID id = inserir(c, situacao, criadoEm);
        banco.update("update sessao_midia set apagada_em = now() where id = ?", id);
        return id;
    }

    @Test
    void assinaturaFtypSoNosBytesQuatroASete() {
        assertThat(VideoCurto.temAssinaturaFtyp(videoDeMentira(64))).isTrue();
        assertThat(VideoCurto.temAssinaturaFtyp(naoEVideo(64))).isFalse();
        assertThat(VideoCurto.temAssinaturaFtyp(new byte[0])).isFalse();
        assertThat(VideoCurto.temAssinaturaFtyp(new byte[] {0, 0, 0, 24, 'f', 't', 'y'})).isFalse();
    }
}
