package br.com.treinos.api.posts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.agente.UsoDoProvedor;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** Temas de hoje, com a busca simulada. Endereços e textos fictícios. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class TemasDoDiaIntegrationTest extends AbstractIntegrationTest {

    private static final String BOA = "https://exemplo.org/materia";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private TemasDoDia temas;

    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        jdbc.update("delete from tema_do_dia");
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private Map<String, String> tema(String titulo, String link) {
        return Map.of("titulo", titulo, "resumo", "Resumo fictício.", "categoria", "TREINO", "link", link);
    }

    /** Uma resposta com uma busca que devolveu {@code enderecos} e o texto final partido em dois blocos, como na citação. */
    private ProvedorDoAgente.Resposta resposta(String texto, String parada, String... enderecos) {
        ArrayNode c = json.createArrayNode();
        c.addObject().put("type", "text").put("text", "Vou buscar [assim].");
        c.addObject().put("type", "server_tool_use").put("name", "web_search").put("id", "srvtoolu_1");
        ArrayNode achados = c.addObject().put("type", "web_search_tool_result").put("tool_use_id", "srvtoolu_1").putArray("content");
        for (String e : enderecos) {
            achados.addObject().put("type", "web_search_result").put("url", e).put("title", "Página").put("page_age", "December 20, 2026");
        }
        int meio = texto.length() / 2;
        c.addObject().put("type", "text").put("text", texto.substring(0, meio));
        c.addObject().put("type", "text").put("text", texto.substring(meio));
        return new ProvedorDoAgente.Resposta(c, parada, ProvedorDoAgenteDeTeste.USO);
    }

    private void enfileirar(List<Map<String, String>> lista, String... enderecos) {
        ProvedorDoAgenteDeTeste.enfileirar(resposta(json.writeValueAsString(lista), "end_turn", enderecos));
    }

    private JsonNode lido() throws Exception {
        return api.get("/posts/temas", admin, 200);
    }

    /** Os temas; havendo algum, são os de hoje. */
    private JsonNode ler() throws Exception {
        JsonNode r = lido();
        if (!r.get("temas").isEmpty()) {
            assertThat(r.get("data").asString()).isEqualTo(hoje.toString());
        }
        return r.get("temas");
    }

    /** Um dia já guardado, buscado às 05:10 de Brasília; sem título, a busca daquele dia não trouxe nada. */
    private void guardar(LocalDate dia, String... titulos) {
        List<Map<String, String>> lista = Stream.of(titulos).map(t -> tema(t, BOA)).toList();
        jdbc.update("insert into tema_do_dia (data, temas, criada_em) values (?, ?::jsonb, ?::timestamptz)",
                dia, json.writeValueAsString(lista), dia + "T05:10:00-03:00");
    }

    private void esperar(LocalDate dia, String... titulos) throws Exception {
        JsonNode r = lido();
        assertThat(r.get("data").asString()).isEqualTo(dia.toString());
        assertThat(r.get("atualizadoEm").asString()).isEqualTo(dia + "T08:10:00Z");
        assertThat(r.get("temas")).extracting(t -> t.get("titulo").asString()).containsExactly(titulos);
    }

    @Test
    void antesDaBuscaDoDiaValemOsUltimosComADataDeles() throws Exception {
        guardar(hoje.minusDays(2), "De anteontem");
        guardar(hoje.minusDays(1), "De ontem");

        esperar(hoje.minusDays(1), "De ontem");
    }

    @Test
    void depoisDaBuscaValemOsDeHoje() throws Exception {
        guardar(hoje.minusDays(1), "De ontem");
        enfileirar(List.of(tema("De hoje", BOA)), BOA);
        temas.rodar();

        assertThat(lido().get("data").asString()).isEqualTo(hoje.toString());
        assertThat(lido().get("atualizadoEm").isNull()).isFalse();
        assertThat(titulos()).containsExactly("De hoje");
    }

    @Test
    void buscaQueFalhaOuNaoAchaNadaMantemOsAnteriores() throws Exception {
        guardar(hoje.minusDays(1), "De ontem");
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        temas.rodar();
        esperar(hoje.minusDays(1), "De ontem");

        jdbc.update("delete from tema_do_dia where data = ?", hoje);
        enfileirar(List.of(), BOA);
        temas.rodar();
        esperar(hoje.minusDays(1), "De ontem");
    }

    @Test
    void semNadaGuardadoVemVazioESemData() throws Exception {
        JsonNode r = lido();
        assertThat(r.get("temas")).isEmpty();
        assertThat(r.path("data").asString("")).isEmpty();
        assertThat(r.path("atualizadoEm").asString("")).isEmpty();
    }

    @Test
    void aLimpezaNaoApagaOUltimoDiaComTema() throws Exception {
        guardar(hoje.minusDays(40), "Mais velho ainda");
        guardar(hoje.minusDays(30), "O último que deu certo");
        guardar(hoje.minusDays(20));
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        temas.rodar();

        assertThat(jdbc.queryForList("select data from tema_do_dia order by data", java.sql.Date.class))
                .extracting(java.sql.Date::toLocalDate).containsExactly(hoje.minusDays(30), hoje);
        esperar(hoje.minusDays(30), "O último que deu certo");
    }

    private List<String> titulos() throws Exception {
        List<String> titulos = new ArrayList<>();
        ler().forEach(t -> titulos.add(t.get("titulo").asString()));
        return titulos;
    }

    @Test
    void buscaUmaVezPorDiaSemDadoDeConsultoria() throws Exception {
        assertThat(ler()).isEmpty();
        enfileirar(List.of(tema("Rotina de treino em 3 dias por semana", BOA)), BOA);
        temas.rodar();
        temas.rodar();

        JsonNode t = ler().get(0);
        assertThat(t.get("titulo").asString()).isEqualTo("Rotina de treino em 3 dias por semana");
        assertThat(t.get("resumo").asString()).isEqualTo("Resumo fictício.");
        assertThat(t.get("categoria").asString()).isEqualTo("TREINO");
        assertThat(t.get("link").asString()).isEqualTo(BOA);
        assertThat(t.get("dataDaFonte").asString()).isEqualTo("2026-12-20");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst())
                .contains("web_search_20250305", "\"max_uses\":6", "\"blocked_domains\":[\"instagram.com\",\"tiktok.com\"]", hoje.toString())
                .doesNotContain(admin.at("/usuario/nome").asString("sem nome"), admin.at("/usuario/email").asString("sem e-mail"));
    }

    @Test
    void soEntraOQueTemFonteDaBuscaEPassaNoFiltro() throws Exception {
        String rede = "https://www.instagram.com/p/abc";
        String tiktok = "https://tiktok.com/@x/video/1";
        String semTls = "http://exemplo.org/materia";
        String script = "javascript:alert(1)";
        List<Map<String, String>> lista = new ArrayList<>(List.of(
                tema("Domínio bloqueado", rede), tema("Outro bloqueado", tiktok), tema("Sem https", semTls), tema("Script", script),
                tema("Link inventado", "https://exemplo.org/inventado"), tema("Testosterona no treino", BOA),
                tema("Resultado garantido", BOA), tema("Perca 5 kg em uma semana", BOA), tema("O treino que viralizou", BOA),
                tema("Agachamento em alta", BOA), tema("Sexo e academia", BOA), tema("Fale em www.exemplo.org", BOA),
                Map.of("titulo", "Categoria errada", "resumo", "x", "categoria", "OUTRA", "link", BOA),
                Map.of("titulo", "Sem resumo", "categoria", "TREINO", "link", BOA)));
        for (int i = 1; i <= 10; i++) {
            lista.add(tema("Bom " + i, BOA));
        }
        enfileirar(lista, BOA, rede, tiktok, semTls, script);
        temas.rodar();

        assertThat(titulos()).containsExactly("Bom 1", "Bom 2", "Bom 3", "Bom 4", "Bom 5", "Bom 6", "Bom 7", "Bom 8");
    }

    @Test
    void falhaERespostaVaziaNaoRepetemNoDia() throws Exception {
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        temas.rodar();
        enfileirar(List.of(tema("Tarde demais", BOA)), BOA);
        temas.rodar();
        assertThat(ler()).isEmpty();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);

        for (String texto : List.of("", "Não achei nada.", "[quebrado", "[{\"titulo\":}]")) {
            jdbc.update("delete from tema_do_dia");
            ProvedorDoAgenteDeTeste.limpar();
            ProvedorDoAgenteDeTeste.enfileirar(resposta(texto, "end_turn", BOA));
            temas.rodar();
            assertThat(ler()).as(texto).isEmpty();
        }
    }

    @Test
    void turnoPausadoContinuaDeOndeParou() throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(resposta("", "pause_turn", BOA));
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto(json.writeValueAsString(List.of(tema("Depois da pausa", BOA)))));
        temas.rodar();

        assertThat(titulos()).containsExactly("Depois da pausa");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(2);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.get(1)).contains("\"role\":\"assistant\"", "web_search_tool_result");
    }

    @Test
    void contatoEEnderecoCaem() {
        assertThat(List.of("Fale em exemplo.com.br", "Chame em wa.me/5511", "Ligue 11 98888-7777", "Escreva para fale@exemplo",
                "Siga @exemplo")).allMatch(TemasDoDia::proibido);
        assertThat(List.of("Aquecimento antes do treino.Como fazer", "Semana de 25/12/2026 na academia", "Descanso de 1.5 minuto"))
                .noneMatch(TemasDoDia::proibido);
    }

    @Test
    void remedioEPromessaCaemSemLevarTreinoComum() {
        assertThat(List.of("A nova caneta", "Efeito emagrecedor", "O que é retatrutida", "Sibutramina volta", "TRT para quem treina",
                "Como perder 10 quilos", "Perder até 5 kg", "Menos 3 kg por mês", "Mude o corpo em 30 dias", "Abdômen em 4 semanas"))
                .allMatch(TemasDoDia::proibido);
        assertThat(List.of("Agachamento em 3 passos", "Treino em 3 dias por semana", "Como não perder o ritmo nas férias"))
                .noneMatch(TemasDoDia::proibido);
    }

    @Test
    void invisivelNoMeioDaPalavraNaoFuraOFiltro() throws Exception {
        enfileirar(List.of(tema("Testos\u200Bterona no treino", BOA), tema("Fale em exem\u00ADplo.com", BOA),
                tema("Mobili\u200Bdade", BOA)), BOA);
        temas.rodar();

        assertThat(titulos()).containsExactly("Mobilidade");
    }

    @Test
    void retomadaPedeSoAsBuscasQueSobraramERegistraOCusto(CapturedOutput saida) {
        ProvedorDoAgente.Resposta pausa = resposta("", "pause_turn", BOA);
        ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(pausa.conteudo(), "pause_turn",
                new UsoDoProvedor(10, 20, 30, 40)), resposta("[]", "end_turn", BOA));
        temas.rodar();

        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.get(0)).contains("\"max_uses\":6");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.get(1)).contains("\"max_uses\":5");
        // A segunda resposta vem com o uso padrão do simulado (1000 e 200).
        assertThat(saida).contains("2 buscas (tokens: 1010 de entrada, 220 de saída, 30 de cache lido, 40 de cache gravado)");
    }

    @Test
    void guardaQuatorzeDias() {
        jdbc.update("insert into tema_do_dia (data) values (?), (?)", hoje.minusDays(14), hoje.minusDays(13));
        temas.rodar();
        assertThat(jdbc.queryForList("select data from tema_do_dia order by data", java.sql.Date.class))
                .extracting(java.sql.Date::toLocalDate).containsExactly(hoje.minusDays(13), hoje);
    }

    @Test
    void semPermissaoNaoLe() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem posts",
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("VITRINE_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/posts/temas", sem, 403);
    }

    @Test
    void dataDaFonteSoQuandoABuscaDiz() {
        LocalDate dia = LocalDate.of(2026, 12, 25);
        assertThat(TemasDoDia.dataDaFonte("April 30, 2026", dia)).isEqualTo(LocalDate.of(2026, 4, 30));
        assertThat(TemasDoDia.dataDaFonte("3 days ago", dia)).isEqualTo(dia.minusDays(3));
        assertThat(TemasDoDia.dataDaFonte("2 weeks ago", dia)).isEqualTo(dia.minusWeeks(2));
        assertThat(TemasDoDia.dataDaFonte("5 hours ago", dia)).isEqualTo(dia);
        assertThat(TemasDoDia.dataDaFonte("", dia)).isNull();
        assertThat(TemasDoDia.dataDaFonte("ontem", dia)).isNull();
    }
}
