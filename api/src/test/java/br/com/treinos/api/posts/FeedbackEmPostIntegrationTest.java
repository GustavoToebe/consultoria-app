package br.com.treinos.api.posts;

import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.integracao.SuporteRepositorio;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Item 45: o que o aluno escreveu só vai a um post com a autorização dele, que ele pode retirar. Dados fictícios. */
@AutoConfigureMockMvc
class FeedbackEmPostIntegrationTest extends AbstractIntegrationTest {

    private static final String MEU = "/aluno/feedback-em-post";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private SuporteRepositorio suportes;

    private ApiDeTeste api;
    private JsonNode treinador;
    private Aluna aluna;

    private record Aluna(UUID id, String nome, JsonNode login, String atualizacao) {
    }

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluna = alunaComAtualizacao("Quitéria Fictícia");
    }

    private Aluna alunaComAtualizacao(String nome) throws Exception {
        UUID id = api.criarAluno(treinador, nome);
        JsonNode login = api.convidarEEntrar(treinador, id);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        String pasta = api.post("/alunos/" + id + "/pastas", treinador,
                Map.of("titulo", "Período fictício", "inicio", hoje.minusDays(27), "fim", hoje), 200).path("id").asString();
        JsonNode criado = api.post("/alunos/" + id + "/planos-treino", treinador,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String plano = criado.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + plano + "/rascunho", treinador, ApiDeTeste.rascunho("Treino fictício",
                ApiDeTeste.treino().conteudo(), criado.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + plano + "/publicar", treinador,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        String versao = api.get("/aluno/atualizacao", login, 200).path("questionarioVersaoId").asString();
        String atualizacao = api.post("/aluno/atualizacao/enviar", login, Map.of("pastaId", pasta, "questionarioVersaoId", versao,
                "respostas", Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6)), 200).path("id").asString();
        return new Aluna(id, nome, login, atualizacao);
    }

    private static Map<String, Object> pagina(String tipo, String titulo, List<String> itens, String... origens) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("tipo", tipo);
        p.put("titulo", titulo);
        p.put("texto", "");
        p.put("itens", itens);
        p.put("textoAlternativo", "");
        p.put("fundo", "LISO");
        p.put("foco", "CENTRO");
        p.put("posicao", "MEIO");
        p.put("origens", List.of(origens));
        return p;
    }

    private static Map<String, Object> doAluno(String... origens) {
        return pagina("FEEDBACKS", "Título do feedback", List.of("Gostei muito do mês"), origens);
    }

    private static Map<String, Object> corpo(Long versao, List<Map<String, Object>> paginas) {
        Map<String, Object> r = new HashMap<>();
        r.put("titulo", "Post fictício");
        r.put("documento", Map.of("formato", "FEED", "fonte", "PADRAO",
                "cores", Map.of("fundo", "#111318", "texto", "#FFFFFF", "destaque", "#C8102E"), "comMarca", false, "paginas", paginas));
        r.put("versao", versao);
        return r;
    }

    private JsonNode criar(JsonNode login, int esperado, List<Map<String, Object>> paginas) throws Exception {
        return api.post("/posts", login, corpo(null, paginas), esperado);
    }

    private JsonNode autorizar(Aluna a, boolean sim) throws Exception {
        return api.put(MEU, a.login(), Map.of("autorizado", sim, "versao", FeedbackEmPostService.VERSAO_DO_TEXTO), 200);
    }

    private boolean daParaUsar(JsonNode login, Aluna a) throws Exception {
        return api.get("/atualizacoes/" + a.atualizacao() + "/feedback-em-post", login, 200).path("autorizado").asBoolean();
    }

    private void exportar(String id, int esperado) throws Exception {
        mvc.perform(post("/posts/" + id + "/exportar?formato=FEED").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().is(esperado));
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode suporte() throws Exception {
        String codigo = "codigo-ficticio-" + UUID.randomUUID();
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluna.id());
        suportes.criar(UUID.randomUUID(), consultoria, OpaqueTokenGenerator.hash(codigo), "op-ficticio", "Operadora Fictícia",
                "operadora@exemplo.test", "Conferir registro", Instant.now().plusSeconds(60));
        return api.post("/auth/suporte/trocar", null, Map.of("codigo", codigo), 200);
    }

    private long auditorias(String acao) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?", Long.class, acao, aluna.id());
    }

    @Test
    void nasceDesligadaSoOPropriaAlunoAutorizaERetira() throws Exception {
        JsonNode inicio = api.get(MEU, aluna.login(), 200);
        assertThat(inicio.path("autorizadoEm").isNull()).isTrue();
        assertThat(inicio.path("versao").asInt()).isEqualTo(FeedbackEmPostService.VERSAO_DO_TEXTO);
        assertThat(inicio.path("texto").asString()).isEqualTo(FeedbackEmPostService.TEXTO);
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        assertThat(criar(treinador, 409, List.of(doAluno(aluna.atualizacao()))).path("codigo").asString())
                .isEqualTo("FEEDBACK_EM_POST_NAO_AUTORIZADO");

        // A equipe e o suporte não leem nem gravam a autorização de ninguém.
        Map<String, Object> sim = Map.of("autorizado", true, "versao", FeedbackEmPostService.VERSAO_DO_TEXTO);
        api.put(MEU, treinador, sim, 403);
        api.get(MEU, treinador, 403);
        api.put(MEU, suporte(), sim, 403);
        assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", true, "versao", 0), 409).path("codigo").asString())
                .isEqualTo("FEEDBACK_EM_POST_TEXTO_DESATUALIZADO");

        // Outro aluno só mexe no próprio: a rota não leva id.
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        assertThat(api.get(MEU, aluna.login(), 200).path("autorizadoEm").isNull()).isTrue();
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        // Uma origem sem autorização na mesma página basta para recusar.
        criar(treinador, 409, List.of(doAluno(outra.atualizacao(), aluna.atualizacao())));

        assertThat(autorizar(aluna, true).path("autorizadoEm").isNull()).isFalse();
        autorizar(aluna, true);
        assertThat(auditorias("FEEDBACK_EM_POST_AUTORIZADO")).isEqualTo(1);
        assertThat(daParaUsar(treinador, aluna)).isTrue();
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(outra.atualizacao(), aluna.atualizacao())));
        String id = salvo.path("id").asString();
        assertThat(salvo.path("feedbackSemAutorizacao").asBoolean()).isFalse();
        assertThat(salvo.path("documento").path("paginas").get(0).path("origens")).hasSize(2);
        exportar(id, 200);
        JsonNode cadastro = api.get("/alunos/" + aluna.id() + "/exportacao", treinador, 200).path("cadastro");
        assertThat(cadastro.path("feedbackEmPostAutorizadoEm").isNull()).isFalse();
        assertThat(cadastro.path("feedbackEmPostVersao").asInt()).isEqualTo(FeedbackEmPostService.VERSAO_DO_TEXTO);

        // Retirou: o que já estava salvo não baixa nem salva com o texto; sem a página dele, volta a salvar.
        assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", false), 200).path("autorizadoEm").isNull()).isTrue();
        api.put(MEU, aluna.login(), Map.of("autorizado", false), 200);
        assertThat(auditorias("FEEDBACK_EM_POST_REVOGADO")).isEqualTo(1);
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        assertThat(api.get("/posts/" + id, treinador, 200).path("feedbackSemAutorizacao").asBoolean()).isTrue();
        exportar(id, 409);
        api.put("/posts/" + id, treinador, corpo(salvo.path("versao").asLong(), List.of(doAluno(aluna.atualizacao()))), 409);
        JsonNode semEla = api.put("/posts/" + id, treinador,
                corpo(salvo.path("versao").asLong(), List.of(pagina("TEXTO", "Da equipe", List.of()))), 200);
        assertThat(semEla.path("feedbackSemAutorizacao").asBoolean()).isFalse();
        exportar(id, 200);
    }

    @Test
    void textoNovoOuAlunoSemAcessoNaoValem() throws Exception {
        autorizar(aluna, true);
        banco.update("update aluno set feedback_em_post_versao = 0 where id = ?", aluna.id());
        assertThat(api.get(MEU, aluna.login(), 200).path("autorizadoEm").isNull()).isTrue();
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        autorizar(aluna, true);
        assertThat(daParaUsar(treinador, aluna)).isTrue();
        // Quem não entra mais no app não consegue retirar: não vale.
        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        criar(treinador, 409, List.of(doAluno(aluna.atualizacao())));
    }

    @Test
    void outraConsultoriaSemPermissaoESuporte() throws Exception {
        autorizar(aluna, true);
        JsonNode vizinho = api.novoTreinador();
        api.get("/atualizacoes/" + aluna.atualizacao() + "/feedback-em-post", vizinho, 404);
        criar(vizinho, 404, List.of(doAluno(aluna.atualizacao())));
        criar(treinador, 404, List.of(doAluno(UUID.randomUUID().toString())));

        JsonNode soPosts = membro(Set.of("POST_ALTERAR"));
        api.get("/atualizacoes/" + aluna.atualizacao() + "/feedback-em-post", soPosts, 403);
        criar(soPosts, 403, List.of(doAluno(aluna.atualizacao())));

        JsonNode deSuporte = suporte();
        assertThat(daParaUsar(deSuporte, aluna)).isFalse();
        criar(deSuporte, 403, List.of(doAluno(aluna.atualizacao())));
        criar(deSuporte, 200, List.of(pagina("TEXTO", "Da equipe", List.of())));
    }

    @Test
    void aIaNaoLeOQueOAlunoEscreveu() throws Exception {
        autorizar(aluna, true);
        // Trocar o tipo da página não libera o "Refazer".
        JsonNode post = criar(treinador, 200, List.of(
                pagina("LISTA", "Frase do aluno no título", List.of("Gostei muito do mês"), aluna.atualizacao()),
                pagina("TEXTO", "Da equipe", List.of())));
        String id = post.path("id").asString();
        long versao = post.path("versao").asLong();
        api.post("/posts/" + id + "/paginas/0/refazer", treinador, Map.of("chave", UUID.randomUUID(), "versao", versao), 422);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();

        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("{\"tipo\":\"TEXTO\",\"titulo\":\"Outro texto\"}"));
        api.post("/posts/" + id + "/paginas/1/refazer", treinador, Map.of("chave", UUID.randomUUID(), "versao", versao), 200);
        await().until(() -> "CONCLUIDA".equals(api.get("/posts/" + id, treinador, 200).path("geracao").path("situacao").asString()));
        assertThat(String.join(" ", ProvedorDoAgenteDeTeste.ENVIADOS)).contains("Da equipe")
                .doesNotContain("Frase do aluno").doesNotContain("Gostei muito");
    }

    @Test
    void anonimizarTiraOTextoDosPostsEApagaOAceite() throws Exception {
        autorizar(aluna, true);
        JsonNode post = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()), pagina("TEXTO", "Da equipe", List.of())));
        String id = post.path("id").asString();
        String soDele = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()))).path("id").asString();
        // A cópia guardada para desfazer a escrita da IA também leva o texto.
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("{\"tipo\":\"TEXTO\",\"titulo\":\"Outro texto\"}"));
        api.post("/posts/" + id + "/paginas/1/refazer", treinador,
                Map.of("chave", UUID.randomUUID(), "versao", post.path("versao").asLong()), 200);
        await().until(() -> "CONCLUIDA".equals(api.get("/posts/" + id, treinador, 200).path("geracao").path("situacao").asString()));
        banco.update("update post_editorial set geracao = jsonb_set(geracao, '{anterior}', jsonb_build_object('paginas', "
                + "documento->'paginas', 'escritoPorIa', false)) where id = ?::uuid", id);

        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluna.id() + "/anonimizar", treinador, Map.of("nomeConfirmado", aluna.nome()), 200);

        assertThat(banco.queryForObject("select string_agg(documento::text || coalesce(geracao::text, ''), ' ') from post_editorial "
                + "where id in (?::uuid, ?::uuid)", String.class, id, soDele)).doesNotContain("Gostei muito").doesNotContain(aluna.atualizacao());
        assertThat(api.get("/posts/" + id, treinador, 200).path("documento").path("paginas")).hasSize(1);
        assertThat(api.get("/posts/" + soDele, treinador, 200).path("documento").path("paginas")).hasSize(1);
        assertThat(banco.queryForObject("select count(*) from aluno where id = ? and feedback_em_post_autorizado_em is null "
                + "and feedback_em_post_versao is null", Integer.class, aluna.id())).isEqualTo(1);
    }
}
