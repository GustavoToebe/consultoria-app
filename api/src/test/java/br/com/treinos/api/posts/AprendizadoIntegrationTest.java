package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.agente.UsoDoProvedor;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** "Ensinar com os seus posts", com o provedor simulado. Nomes, endereços e textos fictícios. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class AprendizadoIntegrationTest extends AbstractIntegrationTest {

    private static final String[] CINCO = {
            "Sentinela um: organizar a semana, sem pressa. Fale com @perfil_ficticio em 11 98888-7777",
            "Zuleica Fictícia Prado treinou hoje", "Bastidores do atendimento", "Mito ou verdade sobre descanso?",
            "Três ideias para o café da manhã"};

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MemoriaDoAgente memoria;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private static byte[] png() throws IOException {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(20, 30, BufferedImage.TYPE_INT_RGB), "png", saida);
        return saida.toByteArray();
    }

    private JsonNode enviar(JsonNode login, int prints, int esperado, String... legendas) throws Exception {
        var pedido = MockMvcRequestBuilders.multipart("/posts/aprendizado");
        for (int i = 0; i < prints; i++) {
            pedido.file(new MockMultipartFile("arquivo", "print" + i + ".png", "image/png", png()));
        }
        if (legendas.length > 0) {
            pedido.param("legenda", legendas);
        }
        pedido.header(HttpHeaders.AUTHORIZATION, "Bearer " + login.get("accessToken").asString());
        var resposta = mvc.perform(pedido).andReturn().getResponse();
        String corpo = resposta.getContentAsString(StandardCharsets.UTF_8);
        assertThat(resposta.getStatus()).as(corpo).isEqualTo(esperado);
        return corpo.isBlank() ? null : json.readTree(corpo);
    }

    private void responder(String texto) {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto(texto));
    }

    private long disponivel() throws Exception {
        return api.get("/posts/aprendizado/previsao", admin, 200).get("disponivel").asLong();
    }

    private <T> T naConsultoria(Supplier<T> acao) {
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
        return TenantContext.executarComo(consultoria, acao);
    }

    private JsonNode secaoDosPosts() throws Exception {
        return api.get("/agente/como-eu-trabalho", admin, 200).path("secoes").valueStream()
                .filter(s -> "POSTS".equals(s.path("secao").asString())).findFirst().orElseThrow();
    }

    private void usar(String texto) throws Exception {
        api.put("/agente/como-eu-trabalho/POSTS", admin,
                Map.of("texto", texto, "versao", secaoDosPosts().path("versao").asString()), 200);
    }

    private static List<String> textos(JsonNode lista) {
        return lista.valueStream().map(JsonNode::asString).toList();
    }

    @Test
    void leLegendasEPrintsSemGuardarNadaESoDevolveOQuePassaNasTravas(CapturedOutput saida) throws Exception {
        api.post("/alunos", admin, Map.of("nome", "Zuleica Fictícia Prado"), 200);
        JsonNode previsao = api.get("/posts/aprendizado/previsao?caracteres=300&prints=1", admin, 200);
        assertThat(previsao.get("minimo").asLong()).isPositive().isLessThanOrEqualTo(previsao.get("maximo").asLong());
        assertThat(previsao.get("leImagem").asBoolean()).isTrue();
        long antes = disponivel();

        responder("""
                ```json
                {"jeitoDeFalar":["Frases curtas e diretas","Cita @perfil_ficticio","Fala do Zuleica sempre",
                  "O post com mais engajamento é o curto","Fala com o público jovem"],
                 "assuntos":["Organização da semana","organização da semana","Testosterona no treino"],
                 "formatos":["Mito e verdade"],
                 "evitar":["Prometer resultado rápido","Legenda longa, que teve menos engajamento"]}
                ```""");
        JsonNode r = enviar(admin, 1, 200, CINCO);

        assertThat(textos(r.get("jeitoDeFalar"))).containsExactly("Frases curtas e diretas");
        assertThat(textos(r.get("assuntos"))).containsExactly("Organização da semana");
        assertThat(textos(r.get("formatos"))).containsExactly("Mito e verdade");
        assertThat(textos(r.get("evitar"))).containsExactly("Prometer resultado rápido");
        assertThat(r.get("creditos").asLong()).isEqualTo(1);
        assertThat(disponivel()).isEqualTo(antes - 1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst())
                .contains("<posts>", "image/jpeg", "Sentinela um", "Post 5:")
                .doesNotContain("perfil_ficticio", "98888", "Zuleica Fictícia Prado");
        String consultoria = "(select consultoria_id from usuario where id = ?::uuid)";
        String eu = admin.path("usuario").path("id").asString();
        for (String tabela : new String[] {"agente_preferencia", "agente_fonte"}) {
            assertThat(jdbc.queryForObject("select count(*) from " + tabela + " where consultoria_id = " + consultoria,
                    Integer.class, eu)).as(tabela).isZero();
        }
        assertThat(secaoDosPosts().path("titulo").asString()).isEqualTo("Nos meus posts");
        assertThat(saida).doesNotContain("Sentinela um", "Frases curtas e diretas");
    }

    @Test
    void usarNosMeusPostsEntraNaEscritaDoPostENuncaNaConversaEDaParaApagar() throws Exception {
        usar("Jeito: Frases curtas\nAssunto frequente: Organização da semana");

        assertThat(naConsultoria(memoria::jeitoDeFalar))
                .containsExactly("Jeito: Frases curtas", "Assunto frequente: Organização da semana");
        assertThat(naConsultoria(memoria::preferenciasDaMensagem)).isEmpty();

        String id = api.post("/posts", admin, Map.of("titulo", "Semana", "documento", Map.of("formato", "FEED", "fonte", "PADRAO",
                "cores", Map.of("fundo", "#111318", "texto", "#FFFFFF", "destaque", "#C8102E"), "comMarca", false,
                "paginas", List.of(Map.of("tipo", "TEXTO", "titulo", "", "texto", "", "fundo", "LISO", "foco", "CENTRO",
                        "posicao", "MEIO")))), 200).get("id").asString();
        api.post("/posts/" + id + "/gerar", admin, Map.of("chave", UUID.randomUUID(), "versao",
                api.get("/posts/" + id, admin, 200).get("versao").asLong(), "ideia", "Constância no treino", "paginas", 1), 200);
        await().atMost(Duration.ofSeconds(20))
                .until(() -> !"GERANDO".equals(api.get("/posts/" + id, admin, 200).at("/geracao/situacao").asString()));
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Jeito: Frases curtas");

        usar("");
        assertThat(naConsultoria(memoria::jeitoDeFalar)).isEmpty();
    }

    @Test
    void foraDeCincoAVintePostsNaoChamaNinguemEVirgulaNaoParteALegenda() throws Exception {
        String[] vinteEUma = Collections.nCopies(21, "Bastidores").toArray(String[]::new);
        for (String[] legendas : new String[][] {{"um, dois, três, quatro, cinco, seis"}, {"a", "b", "c", "d"}, vinteEUma}) {
            assertThat(enviar(admin, 0, 422, legendas).get("codigo").asString()).isEqualTo("APRENDIZADO_INVALIDO");
        }
        enviar(admin, 21, 422);
        assertThat(enviar(admin, 0, 422, "a", "b", "c", "d", "x".repeat(2201)).get("codigo").asString())
                .isEqualTo("APRENDIZADO_INVALIDO");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }

    @Test
    void recusaRespostaQuebradaEProvedorForaNaoCobram() throws Exception {
        responder("{\"jeitoDeFalar\":[\"Direto\"]}");
        enviar(admin, 0, 200, CINCO);
        long antes = disponivel();
        for (String resposta : new String[] {"{\"recusado\":true}", "{\"assuntos\":[\"Ciclo de trembolona\"]}", "{}"}) {
            responder(resposta);
            assertThat(enviar(admin, 0, 422, CINCO).get("codigo").asString()).as(resposta).isEqualTo("APRENDIZADO_RECUSADO");
        }
        responder("não sei");
        enviar(admin, 0, 502, CINCO);
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        enviar(admin, 0, 503, CINCO);
        assertThat(disponivel()).isEqualTo(antes);
    }

    @Test
    void naoCobraMaisQueOMaximoMostradoAntesDeConfirmar() throws Exception {
        String[] legendas = {"Semana organizada", "Bastidores do atendimento", "Mito ou verdade sobre descanso",
                "Ideias para o dia", "Constância no treino"};
        int caracteres = Arrays.stream(legendas).mapToInt(String::length).sum();
        JsonNode previsao = api.get("/posts/aprendizado/previsao?caracteres=" + caracteres + "&prints=0", admin, 200);
        long maximo = previsao.get("maximo").asLong();
        long antes = previsao.get("disponivel").asLong();
        assertThat(antes).isGreaterThan(maximo);
        // O provedor gastou muito além do previsto.
        ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(
                ProvedorDoAgenteDeTeste.texto("{\"jeitoDeFalar\":[\"Direto\"]}").conteudo(), "end_turn",
                new UsoDoProvedor(100_000, 1_500, 0, 0)));

        assertThat(enviar(admin, 0, 200, legendas).get("creditos").asLong()).isEqualTo(maximo);
        assertThat(disponivel()).isEqualTo(antes - maximo);
    }

    @Test
    void semAlterarAMarcaNaoGastaCredito() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Só posts",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("POST_ALTERAR", "AGENTE_USAR"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/posts/aprendizado/previsao", sem, 403);
        enviar(sem, 0, 403, CINCO);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }
}
