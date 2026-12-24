package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Migração por documentos (E3 3A), com uma coleção fictícia: ficha dividida em três páginas, homônimos, página ilegível,
 * avaliação e anamnese. Modo {@code regras}, sem provedor de IA.
 */
@AutoConfigureMockMvc
class MigracaoDaFichaIntegrationTest extends AbstractIntegrationTest {

    private static final String BASE = "/importacoes/assistidas/sessoes";
    private static final String TREINO_A = "\n\nTreino A - Peito\n1. Supino reto - 4x10 - 60s\n";
    private static final String TREINO_B = "\n\nTreino B - Costas\n1. Remada curvada - 3x12\n";
    private static final String PAGINA_3 = "\n\nAvaliação em 10/03/2026\nCintura: 80 cm\nBraço direito 35,5\n"
            + "Tem alguma lesão? Não\nQual o seu objetivo? Ganhar massa\n";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private static String nomeUnico() {
        StringBuilder b = new StringBuilder("Aluna ");
        for (char c : UUID.randomUUID().toString().replace("-", "").substring(0, 10).toCharArray()) {
            b.append(Character.isDigit(c) ? (char) ('k' + (c - '0')) : c);
        }
        return b.substring(0, 6) + Character.toUpperCase(b.charAt(6)) + b.substring(7);
    }

    private JsonNode detalhe(String sessao) throws Exception {
        return api.get(BASE + "/" + sessao, admin, 200);
    }

    private String sessaoCom(String... paginas) throws Exception {
        String id = api.post(BASE, admin, null, 200).path("id").asString();
        int n = 0;
        for (String pagina : paginas) {
            api.post(BASE + "/" + id + "/textos", admin, Map.of("titulo", "Página " + (++n), "conteudo", pagina), 200);
        }
        ler(id);
        return id;
    }

    private void ler(String id) throws Exception {
        api.post(BASE + "/" + id + "/processar", admin, null, 202);
        long fim = System.currentTimeMillis() + 10_000;
        while ("PROCESSANDO".equals(detalhe(id).path("estado").asString())) {
            assertThat(System.currentTimeMillis()).isLessThan(fim);
            Thread.sleep(50);
        }
    }

    private static List<String> ids(JsonNode grupos) {
        List<String> ids = new ArrayList<>();
        grupos.forEach(g -> ids.add(g.path("id").asString()));
        return ids;
    }

    private long contar(String sql, Object... argumentos) {
        return banco.queryForObject(sql, Long.class, argumentos);
    }

    @Test
    void fichaDeTresPaginasReuneSeparaETrocaSoAPaginaComProblema() throws Exception {
        String nome = nomeUnico();
        String sessao = sessaoCom("Aluno: " + nome + TREINO_A, "Aluno: " + nome + TREINO_B, "Aluno: " + nome + PAGINA_3);
        // Dois treinos com o mesmo nome não se juntam sozinhos; a página sem treino entra na primeira.
        JsonNode grupos = detalhe(sessao).path("grupos");
        assertThat(grupos).hasSize(2);
        String g1 = grupos.get(0).path("id").asString();
        String g2 = grupos.get(1).path("id").asString();
        String rota = BASE + "/" + sessao + "/grupos/";

        JsonNode junto = api.post(rota + g1 + "/juntar", admin, Map.of("comGrupoId", g2, "mesmaFicha", true), 200)
                .path("grupos");
        assertThat(junto).hasSize(1);
        assertThat(junto.get(0).path("treino").path("sessoes")).hasSize(2);
        assertThat(junto.get(0).path("paginas")).hasSize(3);
        // O que cada página leu não sai da API.
        assertThat(junto.get(0).path("paginas").get(0).has("lido")).isFalse();
        assertThat(junto.get(0).path("avaliacoes").get(0).path("medidas").path("cintura").asInt()).isEqualTo(80);
        assertThat(junto.get(0).path("anamnese")).hasSize(2);

        api.post(rota + g1 + "/separar", api.novoTreinador(), null, 404);
        JsonNode separados = api.post(rota + g1 + "/separar", admin, null, 200).path("grupos");
        assertThat(separados).hasSize(3);
        assertThat(separados.get(0).path("id").asString()).isEqualTo(g1);

        // Junta de novo e tira só a página do treino B: o resto fica.
        JsonNode outraVez = api.post(rota + g1 + "/juntar", admin,
                Map.of("comGruposIds", ids(separados).subList(1, 3), "mesmaFicha", true), 200);
        String arquivoB = null;
        for (JsonNode a : outraVez.path("arquivos")) {
            if ("Página 2".equals(a.path("nomeOriginal").asString())) {
                arquivoB = a.path("id").asString();
            }
        }
        String doArquivo = BASE + "/" + sessao + "/arquivos/" + arquivoB;
        api.delete(doArquivo, api.novoTreinador(), 404);
        JsonNode semB = api.delete(doArquivo, admin, 200);
        assertThat(semB.path("arquivos")).hasSize(2);
        assertThat(semB.path("grupos")).hasSize(1);
        assertThat(semB.path("grupos").get(0).path("treino").path("sessoes")).hasSize(1);
        assertThat(semB.path("grupos").get(0).path("avaliacoes")).hasSize(1);
        assertThat(semB.path("duvidas").toString()).doesNotContain("Remada");
    }

    @Test
    void paginaIlegivelFicaComOMotivoESaiSemLevarAsOutras() throws Exception {
        String id = sessaoCom("Aluno: " + nomeUnico() + TREINO_A);
        mvc.perform(MockMvcRequestBuilders.multipart(BASE + "/" + id + "/arquivos")
                        .file(new MockMultipartFile("arquivo", "digitalizado.pdf", "application/pdf",
                                "%PDF-1.4 arquivo cortado".getBytes(StandardCharsets.UTF_8)))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isOk());
        ler(id);
        JsonNode arquivos = detalhe(id).path("arquivos");
        JsonNode ruim = arquivos.get(1);
        assertThat(ruim.path("erroCodigo").asString("")).isNotEmpty();

        JsonNode depois = api.delete(BASE + "/" + id + "/arquivos/" + ruim.path("id").asString(), admin, 200);
        assertThat(depois.path("arquivos")).hasSize(1);
        assertThat(depois.path("grupos")).hasSize(1);
    }

    @Test
    void gravaAsPartesEscolhidasComAnamneseLigadaSemDuplicarNemDarBoasVindas() throws Exception {
        JsonNode regra = api.post("/automacoes/regras", admin, Map.of("nome", "Boas-vindas", "evento", "BOAS_VINDAS",
                "hora", 9, "modo", "AUTOMATICO", "publico", "TODOS", "texto", "Que bom ter você aqui."), 200);
        api.post("/automacoes/regras/" + regra.path("id").asString() + "/ativar", admin, null, 200);
        JsonNode questionario = api.post("/questionarios", admin,
                Map.of("nome", "Ficha " + UUID.randomUUID(), "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        String q = questionario.path("id").asString();
        JsonNode salvo = api.put("/questionarios/" + q, admin, Map.of("nome", questionario.path("nome").asString(),
                "versao", questionario.path("versao").asLong(), "conteudo", Map.of("instrucoes", List.of(), "secoes",
                        List.of(Map.of("uid", "s1", "titulo", "Geral", "perguntas", List.of(
                                Map.of("id", "lesao", "tipo", "SIM_NAO", "rotulo", "Lesão?", "obrigatoria", true),
                                Map.of("id", "objetivo", "tipo", "TEXTO", "rotulo", "Objetivo", "obrigatoria", true)))))),
                200);
        api.post("/questionarios/" + q + "/publicar", admin,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", false), 200);
        assertThat(api.get("/importacoes/assistidas/anamneses/" + q + "/perguntas", admin, 200)).hasSize(2);
        api.get("/importacoes/assistidas/anamneses/" + q + "/perguntas", api.novoTreinador(), 404);

        String nome = nomeUnico();
        String sessao = sessaoCom("Aluno: " + nome + TREINO_A + PAGINA_3);
        String grupo = detalhe(sessao).path("grupos").get(0).path("id").asString();
        String daSessao = BASE + "/" + sessao;

        // A revisão salva volta na releitura e não muda a revisão da sessão.
        int revisao = detalhe(sessao).path("revisao").asInt();
        Map<String, Object> onde = Map.of("conferidos", List.of(grupo), "partes", List.of("AVALIACOES"));
        api.put(daSessao + "/revisao", api.novoTreinador(), onde, 404);
        api.put(daSessao + "/revisao", admin, onde, 200);
        assertThat(detalhe(sessao).path("revisaoSalva").path("conferidos").get(0).asString()).isEqualTo(grupo);
        assertThat(detalhe(sessao).path("revisao").asInt()).isEqualTo(revisao);

        Map<String, Object> pedido = Map.of("gruposIds", List.of(grupo), "revisaoEsperada", revisao,
                "hashPrevia", detalhe(sessao).path("hashPrevia").asString(), "chaveIdempotencia", "chave-" + nome,
                "partes", List.of("AVALIACOES"), "anamnese", Map.of("questionarioId", q, "perguntas",
                        Map.of("Tem alguma lesão?", "lesao", "Qual o seu objetivo?", "objetivo")));
        JsonNode r = api.post(daSessao + "/confirmar", admin, pedido, 200);
        assertThat(r.path("alunosCriados").asInt()).isEqualTo(1);
        assertThat(r.path("treinosCriados").asInt()).isZero();
        assertThat(r.path("avaliacoesGravadas").asInt()).isEqualTo(1);
        assertThat(r.path("anamnesesCriadas").asInt()).isEqualTo(1);
        assertThat(r.path("respostasIgnoradas").asInt()).isZero();

        // Reenviar a mesma confirmação devolve o mesmo resultado sem gravar de novo.
        assertThat(api.post(daSessao + "/confirmar", admin, pedido, 200).path("alunosCriados").asInt()).isEqualTo(1);
        UUID aluno = UUID.fromString(r.path("alunos").get(0).path("alunoId").asString());
        assertThat(contar("select count(*) from aluno where lower(nome) = lower(?)", nome)).isEqualTo(1);
        assertThat(contar("select count(*) from avaliacao_fisica where aluno_id = ?", aluno)).isEqualTo(1);
        assertThat(contar("select count(*) from anamnese where aluno_id = ?", aluno)).isEqualTo(1);
        assertThat(contar("select count(*) from plano_treino where aluno_id = ?", aluno)).isZero();
        assertThat(contar("select count(*) from automacao_entrega where aluno_id = ? and ocorrencia = 'unica' "
                + "and situacao = 'IGNORADA'", aluno)).isEqualTo(1);
    }
}
