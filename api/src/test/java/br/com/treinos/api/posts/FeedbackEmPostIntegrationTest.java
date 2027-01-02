package br.com.treinos.api.posts;

import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgente;
import br.com.treinos.api.agente.ProvedorDoAgenteDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.integracao.SuporteRepositorio;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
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
    @Autowired private PlatformTransactionManager transacoes;
    @MockitoSpyBean private CreditosDoAgente creditos;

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
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        nascidoEm(id, hoje.minusYears(18));
        JsonNode login = api.convidarEEntrar(treinador, id);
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

    /** Página Feedbacks com o dono de cada balão; nulo = digitado pela equipe. */
    private static Map<String, Object> baloes(List<String> itens, List<String> donos, String... origens) {
        Map<String, Object> p = pagina("FEEDBACKS", "O que dizem", itens, origens);
        p.put("origensDosItens", donos);
        return p;
    }

    private static Map<String, Object> corpo(Long versao, List<Map<String, Object>> paginas) {
        Map<String, Object> r = new HashMap<>();
        r.put("titulo", "Post fictício");
        r.put("documento", Map.of("formato", "FEED", "fonte", "PADRAO",
                "cores", Map.of("fundo", "#111318", "texto", "#FFFFFF", "destaque", "#C8102E"), "comMarca", false, "paginas", paginas));
        r.put("versao", versao);
        r.put("trechoConferido", true);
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
        return membro(permissoes, false);
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "soAlunosProprios", soAlunosProprios,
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

    private void responsavel(JsonNode membro) {
        banco.update("update aluno set responsavel_id = ?::uuid where id = ?", membro.path("usuario").path("id").asString(), aluna.id());
    }

    private void nascidoEm(UUID aluno, LocalDate data) {
        banco.update("update aluno set data_nascimento = ? where id = ?", data, aluno);
    }

    private void anonimizar() throws Exception {
        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluna.id() + "/anonimizar", treinador, Map.of("nomeConfirmado", aluna.nome()), 200);
    }

    private String situacaoDaGeracao(String id) throws Exception {
        return api.get("/posts/" + id, treinador, 200).path("geracao").path("situacao").asString();
    }

    private String guardado(String id) {
        return banco.queryForObject("select documento::text || coalesce(geracao::text, '') from post_editorial where id = ?::uuid",
                String.class, id);
    }

    private static <T> CompletableFuture<T> emOutraThread(Callable<T> acao) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                return acao.call();
            } catch (Exception e) {
                throw new CompletionException(e);
            }
        });
    }

    /**
     * A anonimização trava a consultoria e depois os posts. Quem salva tem de travar na mesma ordem: enquanto espera a
     * consultoria, não pode já estar segurando o post.
     */
    private void esperaAConsultoriaSemSegurarOPost(String post, Callable<?> pedido) throws Exception {
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluna.id());
        CompletableFuture<?> resposta = new TransactionTemplate(transacoes).execute(status -> {
            banco.queryForList("select id from consultoria where id = ? for no key update", consultoria);
            var outra = emOutraThread(pedido);
            await().pollInSameThread().until(() -> banco.queryForObject("select count(*) from pg_locks l where not l.granted "
                    + "and pg_backend_pid() = any(pg_blocking_pids(l.pid))", Integer.class) > 0);
            banco.queryForList("select id from post_editorial where id = ?::uuid for no key update nowait", post);
            return outra;
        });
        resposta.get(20, TimeUnit.SECONDS);
    }

    private long auditorias(String acao) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?", Long.class, acao, aluna.id());
    }

    @Test
    void nasceDesligadaSoOPropriaAlunoAutorizaERetira() throws Exception {
        JsonNode ficha = api.get("/alunos/" + aluna.id(), treinador, 200);
        assertThat(ficha.has("feedbackEmPostAutorizadoEm")).isFalse();
        assertThat(ficha.has("feedbackEmPostVersao")).isFalse();
        JsonNode inicio = api.get(MEU, aluna.login(), 200);
        assertThat(inicio.path("autorizadoEm").isNull()).isTrue();
        assertThat(inicio.path("versao").asInt()).isEqualTo(FeedbackEmPostService.VERSAO_DO_TEXTO);
        assertThat(inicio.path("texto").asString()).isEqualTo("Autorizo a consultoria a usar trechos do que escrevi nas minhas "
                + "atualizações, inclusive nas que já enviei, em posts de divulgação, sem o meu nome e sem a minha foto. O trecho pode "
                + "ser encurtado, sem mudar o sentido. Autorizar é opcional e não muda nada no meu acompanhamento. Posso retirar "
                + "quando quiser; o que já foi baixado ou publicado não some sozinho.");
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
        assertThat(cadastro.has("feedbackEmPostAutorizadoEm")).isTrue();
        assertThat(cadastro.path("feedbackEmPostVersao").asInt()).isEqualTo(FeedbackEmPostService.VERSAO_DO_TEXTO);

        // Retirou: o texto sai do post salvo, e salvar de volta com a origem dele não passa.
        assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", false), 200).path("autorizadoEm").isNull()).isTrue();
        api.put(MEU, aluna.login(), Map.of("autorizado", false), 200);
        assertThat(auditorias("FEEDBACK_EM_POST_REVOGADO")).isEqualTo(1);
        assertThat(daParaUsar(treinador, aluna)).isFalse();
        JsonNode depois = api.get("/posts/" + id, treinador, 200);
        assertThat(depois.toString()).doesNotContain("Gostei muito").doesNotContain(aluna.atualizacao());
        assertThat(depois.path("feedbackSemAutorizacao").asBoolean()).isFalse();
        long versao = depois.path("versao").asLong();
        assertThat(api.put("/posts/" + id, treinador, corpo(versao, List.of(doAluno(aluna.atualizacao()))), 409)
                .path("codigo").asString()).isEqualTo("FEEDBACK_EM_POST_NAO_AUTORIZADO");
        api.put("/posts/" + id, treinador, corpo(versao, List.of(pagina("TEXTO", "Da equipe", List.of()))), 200);
        exportar(id, 200);
    }

    @Test
    void retirarTiraDoPostSalvoSoOTextoDaqueleAluno() throws Exception {
        autorizar(aluna, true);
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        String a = aluna.atualizacao();
        String o = outra.atualizacao();
        JsonNode post = criar(treinador, 200, List.of(
                baloes(List.of("Gostei muito do mês", "Rendi mais", "Escrito pela equipe"), Arrays.asList(a, o, null), a, o),
                doAluno(a),
                baloes(List.of("Dormi melhor"), List.of(o), o),
                pagina("TEXTO", "Da equipe", List.of())));
        String id = post.path("id").asString();
        // Sem saber de quem é cada balão (post antigo ou app desatualizado), a página misturada sai inteira.
        String semDono = criar(treinador, 200, List.of(pagina("FEEDBACKS", "Mês bom", List.of("Amei as aulas", "Voltei a correr"), a, o)))
                .path("id").asString();
        // A cópia guardada para desfazer a escrita da IA também leva o texto.
        banco.update("update post_editorial set geracao = jsonb_build_object('paginas', 1, 'prontas', 0, 'anterior', "
                + "jsonb_build_object('paginas', documento->'paginas', 'escritoPorIa', false)) where id = ?::uuid", id);

        autorizar(aluna, false);

        assertThat(guardado(id)).contains("Rendi mais", "Escrito pela equipe", "Dormi melhor").doesNotContain("Gostei muito")
                .doesNotContain(a);
        assertThat(guardado(semDono)).doesNotContain("Amei as aulas").doesNotContain("Voltei a correr").doesNotContain(a);
        JsonNode depois = api.get("/posts/" + id, treinador, 200);
        JsonNode paginas = depois.path("documento").path("paginas");
        assertThat(paginas).hasSize(4);
        assertThat(paginas.get(0).path("itens").toString()).isEqualTo("[\"Rendi mais\",\"Escrito pela equipe\"]");
        assertThat(paginas.get(0).path("origens").toString()).isEqualTo("[\"" + o + "\"]");
        assertThat(paginas.get(0).path("origensDosItens").toString()).isEqualTo("[\"" + o + "\",null]");
        assertThat(paginas.get(1).path("titulo").asString()).isEmpty();
        assertThat(paginas.get(1).path("itens")).isEmpty();
        assertThat(paginas.get(2).path("itens")).hasSize(1);
        assertThat(paginas.get(3).path("titulo").asString()).isEqualTo("Da equipe");
        assertThat(depois.path("feedbackSemAutorizacao").asBoolean()).isFalse();
        assertThat(depois.path("versao").asLong()).isGreaterThan(post.path("versao").asLong());
        // O editor aberto antes da retirada não grava por cima.
        assertThat(api.put("/posts/" + id, treinador, corpo(post.path("versao").asLong(), List.of(doAluno(a))), 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        // Autorizar de novo não devolve o que saiu.
        autorizar(aluna, true);
        assertThat(guardado(id)).doesNotContain("Gostei muito");
    }

    /** Texto de aluno movido de balão continua dele, diga o app o que disser; item em branco sai junto com o dono. */
    @Test
    void oDonoDoBalaoAcompanhaOTexto() throws Exception {
        autorizar(aluna, true);
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        String a = aluna.atualizacao();
        String o = outra.atualizacao();
        JsonNode salvo = criar(treinador, 200, List.of(
                baloes(List.of("Gostei muito do mês", " ", "Rendi mais"), Arrays.asList(a, null, o), a, o)));
        JsonNode pagina = salvo.path("documento").path("paginas").get(0);
        assertThat(pagina.path("origensDosItens").toString()).isEqualTo("[\"" + a + "\",\"" + o + "\"]");

        pagina = api.put("/posts/" + salvo.path("id").asString(), treinador, corpo(salvo.path("versao").asLong(),
                List.of(baloes(List.of("Rendi mais", "Gostei muito do mês"), List.of(a, o), a, o))), 200)
                .path("documento").path("paginas").get(0);
        assertThat(pagina.path("origensDosItens").toString()).isEqualTo("[\"" + o + "\",\"" + a + "\"]");

        // Lista de donos que não bate com a dos balões não vale nada.
        JsonNode torta = criar(treinador, 200, List.of(baloes(List.of("Um", "Dois"), List.of(a), a)));
        assertThat(torta.path("documento").path("paginas").get(0).path("origensDosItens")).isEmpty();
    }

    /** Tirar o balão dele à mão deixa a origem na página: a retirada não leva junto o texto de quem ainda autoriza. */
    @Test
    void retirarNaoLevaOTextoDosOutrosDepoisQueOBalaoDeleSaiuNemOTextoIgual() throws Exception {
        autorizar(aluna, true);
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        String a = aluna.atualizacao();
        String o = outra.atualizacao();
        JsonNode salvo = criar(treinador, 200, List.of(
                baloes(List.of("Gostei muito do mês", "Rendi mais"), List.of(a, o), a, o),
                baloes(List.of("Muito bom!", "Muito bom!"), List.of(a, o), a, o)));
        String id = salvo.path("id").asString();
        api.put("/posts/" + id, treinador, corpo(salvo.path("versao").asLong(), List.of(
                baloes(List.of("Rendi mais"), List.of(o), a, o),
                baloes(List.of("Muito bom!", "Muito bom!"), List.of(a, o), a, o))), 200);

        autorizar(aluna, false);

        JsonNode paginas = api.get("/posts/" + id, treinador, 200).path("documento").path("paginas");
        for (int i = 0; i < 2; i++) {
            assertThat(paginas.get(i).path("itens")).hasSize(1);
            assertThat(paginas.get(i).path("origensDosItens").toString()).isEqualTo("[\"" + o + "\"]");
        }
        assertThat(paginas.get(0).path("itens").get(0).asString()).isEqualTo("Rendi mais");
    }

    /** Copiado à mão para a legenda, o nome do post ou outra página, o trecho sai junto. Frase curta é da equipe e fica. */
    @Test
    void retirarApagaACopiaForaDaPaginaDoAluno() throws Exception {
        autorizar(aluna, true);
        Map<String, Object> copia = pagina("TEXTO", "gostei muito do", List.of("Disseram: Gostei muito do mês", "Vem treinar"));
        copia.put("texto", "Gostei  MUITO do mês");
        copia.put("textoAlternativo", "Balão: gostei muito do mês");
        Map<String, Object> corpo = corpo(null, List.of(doAluno(aluna.atualizacao()), copia, pagina("TEXTO", "Da equipe", List.of())));
        corpo.put("titulo", "Gostei muito do mês");
        corpo.put("legenda", "Olha o que disseram:  GOSTEI MUITO\ndo mês!");
        String id = api.post("/posts", treinador, corpo, 200).path("id").asString();
        banco.update("update post_editorial set geracao = jsonb_build_object('paginas', 1, 'prontas', 0, 'anterior', "
                + "jsonb_build_object('paginas', documento->'paginas', 'legenda', legenda, 'escritoPorIa', false)) "
                + "where id = ?::uuid", id);

        autorizar(aluna, false);

        assertThat(banco.queryForObject("select lower(titulo || coalesce(legenda, '') || documento::text || geracao::text) "
                + "from post_editorial where id = ?::uuid", String.class, id)).doesNotContain("muito do");
        JsonNode depois = api.get("/posts/" + id, treinador, 200);
        assertThat(depois.path("titulo").asString()).isEqualTo("Novo post");
        JsonNode paginas = depois.path("documento").path("paginas");
        assertThat(paginas.get(1).path("itens").toString()).isEqualTo("[\"Vem treinar\"]");
        assertThat(paginas.get(2).path("titulo").asString()).isEqualTo("Da equipe");
        exportar(id, 200);
    }

    /** Sem a conta, a página que tinha texto do aluno sai inteira, mesmo com balões de outro. */
    @Test
    void anonimizarEsvaziaAPaginaMisturadaInteira() throws Exception {
        autorizar(aluna, true);
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        String id = criar(treinador, 200, List.of(baloes(List.of("Gostei muito do mês", "Rendi mais"),
                List.of(aluna.atualizacao(), outra.atualizacao()), aluna.atualizacao(), outra.atualizacao()))).path("id").asString();

        anonimizar();

        assertThat(guardado(id)).doesNotContain("Gostei muito").doesNotContain("Rendi mais");
    }

    /** Quem retirou antes de o texto ser apagado e autoriza de novo não traz o texto antigo de volta. */
    @Test
    void autorizarDeNovoNaoTrazOTextoDeUmaRetiradaAntiga() throws Exception {
        autorizar(aluna, true);
        String id = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()))).path("id").asString();
        banco.update("update aluno set feedback_em_post_autorizado_em = null, feedback_em_post_versao = null where id = ?", aluna.id());

        autorizar(aluna, true);

        assertThat(guardado(id)).doesNotContain("Gostei muito");
    }

    /** Quem retirou antes de o texto passar a ser apagado: a API não o entrega, e nada do que está gravado se perde. */
    @Test
    void retiradaAntigaNaoEntregaOTexto() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()), pagina("TEXTO", "Da equipe", List.of())));
        String id = salvo.path("id").asString();
        banco.update("update aluno set feedback_em_post_autorizado_em = null, feedback_em_post_versao = null where id = ?", aluna.id());

        for (JsonNode lido : List.of(api.get("/posts/" + id, treinador, 200), api.get("/posts", treinador, 200))) {
            assertThat(lido.toString()).doesNotContain("Gostei muito").doesNotContain("Título do feedback");
        }
        assertThat(api.get("/posts/" + id, treinador, 200).path("feedbackSemAutorizacao").asBoolean()).isTrue();
        exportar(id, 409);
        assertThat(guardado(id)).contains("Gostei muito");
        // "Apagar páginas de aluno" continua funcionando.
        api.put("/posts/" + id, treinador, corpo(salvo.path("versao").asLong(), List.of(pagina("TEXTO", "Da equipe", List.of()))), 200);
        assertThat(guardado(id)).doesNotContain("Gostei muito");
    }

    /** Só a retirada apaga: o que deixa de valer por outro motivo trava salvar e baixar, e o texto fica. */
    @Test
    void oQueDeixaDeValerSemRetiradaNaoApaga() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();
        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);

        JsonNode visto = api.get("/posts/" + id, treinador, 200);
        assertThat(visto.toString()).contains("Gostei muito");
        assertThat(visto.path("feedbackSemAutorizacao").asBoolean()).isTrue();
        exportar(id, 409);
        api.put("/posts/" + id, treinador, corpo(salvo.path("versao").asLong(), List.of(doAluno(aluna.atualizacao()))), 409);
    }

    /** A mesma ordem da anonimização: quem retira espera a consultoria sem segurar o aluno. */
    @Test
    void retirarTravaAConsultoriaAntesDoAluno() throws Exception {
        autorizar(aluna, true);
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluna.id());
        CompletableFuture<?> resposta = new TransactionTemplate(transacoes).execute(status -> {
            banco.queryForList("select id from consultoria where id = ? for no key update", consultoria);
            var outra = emOutraThread(() -> autorizar(aluna, false));
            await().pollInSameThread().until(() -> banco.queryForObject("select count(*) from pg_locks l where not l.granted "
                    + "and pg_backend_pid() = any(pg_blocking_pids(l.pid))", Integer.class) > 0);
            banco.queryForList("select id from aluno where id = ? for no key update nowait", aluna.id());
            return outra;
        });
        resposta.get(20, TimeUnit.SECONDS);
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

    /** A mesma regra das fotos na página da consultoria: sem data de nascimento conta como menor. */
    @Test
    void menorOuSemDataDeNascimentoNaoAutorizaMasRetira() throws Exception {
        Map<String, Object> sim = Map.of("autorizado", true, "versao", FeedbackEmPostService.VERSAO_DO_TEXTO);
        assertThat(api.get(MEU, aluna.login(), 200).path("podeAutorizar").asBoolean()).isTrue();
        autorizar(aluna, true);
        LocalDate umDiaAntesDos18 = LocalDate.now(Fuso.BRASILIA).minusYears(18).plusDays(1);
        for (LocalDate data : new LocalDate[] {null, umDiaAntesDos18}) {
            // Já tinha autorizado e o cadastro mudou: deixa de valer, e ela ainda vê que está ligado para desligar.
            nascidoEm(aluna.id(), data);
            JsonNode ligado = api.get(MEU, aluna.login(), 200);
            assertThat(ligado.path("autorizadoEm").isNull()).isFalse();
            assertThat(ligado.path("podeAutorizar").asBoolean()).isFalse();
            assertThat(daParaUsar(treinador, aluna)).isFalse();
            assertThat(criar(treinador, 409, List.of(doAluno(aluna.atualizacao()))).path("codigo").asString())
                    .isEqualTo("FEEDBACK_EM_POST_NAO_AUTORIZADO");

            assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", false), 200).path("autorizadoEm").isNull()).isTrue();
            assertThat(api.put(MEU, aluna.login(), sim, 409).path("codigo").asString())
                    .isEqualTo("FEEDBACK_EM_POST_SO_MAIOR_DE_IDADE");

            nascidoEm(aluna.id(), LocalDate.now(Fuso.BRASILIA).minusYears(18));
            autorizar(aluna, true);
            assertThat(daParaUsar(treinador, aluna)).isTrue();
        }
    }

    /** Dizer que falta autorização a quem não lê o texto contaria o que ele não pode saber do aluno. */
    @Test
    void soQuemLeTodasAsPaginasSabeQueFaltaAutorizacao() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(pagina("TEXTO", "Da equipe", List.of()), doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();
        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);

        JsonNode doDono = api.get("/posts/" + id, treinador, 200);
        assertThat(doDono.path("feedbackSemAutorizacao").asBoolean()).isTrue();
        assertThat(doDono.path("paginasEscondidas")).isEmpty();
        for (JsonNode semLer : List.of(membro(Set.of("POST_ALTERAR")), suporte(),
                membro(Set.of("POST_ALTERAR", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"), true))) {
            JsonNode visto = api.get("/posts/" + id, semLer, 200);
            assertThat(visto.path("feedbackSemAutorizacao").asBoolean()).isFalse();
            assertThat(visto.path("paginasEscondidas").toString()).isEqualTo("[1]");
        }
    }

    /** Página que a própria pessoa esvaziou chega em branco como a escondida: só a API sabe a diferença. */
    @Test
    void paginaEsvaziadaPorQuemPodeLerNaoContaComoEscondida() throws Exception {
        autorizar(aluna, true);
        JsonNode travado = membro(Set.of("POST_ALTERAR", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"), true);
        responsavel(travado);
        JsonNode vazia = criar(travado, 200, List.of(pagina("FEEDBACKS", "", List.of(), aluna.atualizacao())));
        assertThat(vazia.path("paginasEscondidas").isArray()).isTrue();
        assertThat(vazia.path("paginasEscondidas")).isEmpty();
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

        anonimizar();

        assertThat(banco.queryForObject("select string_agg(documento::text || coalesce(geracao::text, ''), ' ') from post_editorial "
                + "where id in (?::uuid, ?::uuid)", String.class, id, soDele)).doesNotContain("Gostei muito").doesNotContain(aluna.atualizacao());
        // A página do aluno vira uma em branco no mesmo lugar: quem estiver escrevendo por índice não erra de página.
        JsonNode paginas = api.get("/posts/" + id, treinador, 200).path("documento").path("paginas");
        assertThat(paginas).hasSize(2);
        assertThat(paginas.get(0).path("titulo").asString()).isEmpty();
        assertThat(paginas.get(0).path("itens")).isEmpty();
        assertThat(api.get("/posts/" + soDele, treinador, 200).path("documento").path("paginas")).hasSize(1);
        assertThat(banco.queryForObject("select count(*) from aluno where id = ? and feedback_em_post_autorizado_em is null "
                + "and feedback_em_post_versao is null", Integer.class, aluna.id())).isEqualTo(1);
    }

    @Test
    void perfilTravadoSoUsaOTextoDosPropriosAlunos() throws Exception {
        autorizar(aluna, true);
        JsonNode travado = membro(Set.of("POST_ALTERAR", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"), true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();

        assertThat(criar(travado, 404, List.of(doAluno(aluna.atualizacao()))).toString()).contains("Atualização não encontrada.");
        api.put("/posts/" + id, travado, corpo(salvo.path("versao").asLong(), List.of(doAluno(aluna.atualizacao()))), 404);
        mvc.perform(post("/posts/" + id + "/exportar?formato=FEED").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(travado)))
                .andExpect(status().isNotFound());

        responsavel(travado);
        criar(travado, 200, List.of(doAluno(aluna.atualizacao())));
    }

    @Test
    void textoQueVoltaIgualSemOrigemHerdaAOrigem() throws Exception {
        autorizar(aluna, true);
        Map<String, Object> daAluna = pagina("FEEDBACKS", "Feedbacks", List.of("Gostei muito do mês"), aluna.atualizacao());
        JsonNode salvo = criar(treinador, 200, List.of(daAluna));
        String id = salvo.path("id").asString();

        // Mesmo texto, em outra página, outro tipo e outro campo, sem origem. O "Feedbacks" do app não prova nada.
        JsonNode outra = api.put("/posts/" + id, treinador, corpo(salvo.path("versao").asLong(), List.of(
                pagina("TEXTO", "Feedbacks", List.of("Só da equipe")),
                pagina("FRASE", "Gostei muito do mês", List.of()))), 200);
        JsonNode paginas = outra.path("documento").path("paginas");
        assertThat(paginas.get(0).path("origens")).isEmpty();
        assertThat(paginas.get(1).path("origens").toString()).contains(aluna.atualizacao());

        // Quem não vale mais (sem ter retirado) continua achado pelo texto.
        api.patch("/alunos/" + aluna.id() + "/situacao", treinador, Map.of("ativo", false), 200);
        api.put("/posts/" + id, treinador, corpo(outra.path("versao").asLong(),
                List.of(pagina("LISTA", "Outro título", List.of("Gostei muito do mês")))), 409);
    }

    @Test
    void acessoPausadoRetiraMasNaoAutoriza() throws Exception {
        autorizar(aluna, true);
        banco.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", aluna.id());
        // Retirar é tão fácil quanto autorizar: a tela ainda lê o estado.
        assertThat(api.get(MEU, aluna.login(), 200).path("autorizadoEm").isNull()).isFalse();
        assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", false), 200).path("autorizadoEm").isNull()).isTrue();
        assertThat(api.put(MEU, aluna.login(), Map.of("autorizado", true, "versao", FeedbackEmPostService.VERSAO_DO_TEXTO), 403)
                .path("codigo").asString()).isEqualTo("ACESSO_PAUSADO_POR_ATRASO");
    }

    @Test
    void quemNaoPodeLerNaoVeOTextoNemOApaga() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()), pagina("TEXTO", "Da equipe", List.of())));
        String id = salvo.path("id").asString();
        long versao = salvo.path("versao").asLong();
        JsonNode soPosts = membro(Set.of("POST_ALTERAR"));
        JsonNode travado = membro(Set.of("POST_ALTERAR", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"), true);

        for (JsonNode quem : List.of(soPosts, travado, suporte())) {
            JsonNode lido = api.get("/posts/" + id, quem, 200);
            assertThat(lido.toString()).contains("Da equipe").doesNotContain("Gostei muito").doesNotContain("Título do feedback");
            assertThat(lido.path("documento").path("paginas").get(0).path("origens")).hasSize(1);
            assertThat(api.get("/posts", quem, 200).toString()).doesNotContain("Gostei muito").doesNotContain("Título do feedback");
            // Salvar por cima sem a página (ou sem a origem) apagaria o que a pessoa nem vê.
            api.put("/posts/" + id, quem, corpo(versao, List.of(pagina("TEXTO", "Da equipe", List.of()))), 403);
            assertThat(guardado(id)).contains("Gostei muito");
        }
        api.post("/posts/" + id + "/gerar", membro(Set.of("POST_ALTERAR", "AGENTE_USAR")), Map.of("chave", UUID.randomUUID(), "versao", versao,
                "ideia", "Rotina de treino", "paginas", 1), 403);
        assertThat(guardado(id)).contains("Gostei muito");

        responsavel(travado);
        assertThat(api.get("/posts/" + id, travado, 200).toString()).contains("Gostei muito");
        assertThat(api.get("/posts/" + id, treinador, 200).toString()).contains("Gostei muito");
    }

    @Test
    void salvarEEnviarImagemTravamAConsultoriaAntesDoPost() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();
        esperaAConsultoriaSemSegurarOPost(id, () -> api.put("/posts/" + id, treinador,
                corpo(salvo.path("versao").asLong(), List.of(doAluno(aluna.atualizacao()))), 200));
        byte[] jpeg = FotosDeTeste.comMetadados(FotosDeTeste.jpeg(Color.GREEN));
        esperaAConsultoriaSemSegurarOPost(id, () -> mvc.perform(multipart("/posts/" + id + "/imagens")
                .file(new MockMultipartFile("arquivo", "foto.jpg", "image/jpeg", jpeg))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador))).andExpect(status().isOk()));
    }

    @Test
    void anonimizarNaoTravaPostSemTextoDoAluno() throws Exception {
        String id = criar(treinador, 200, List.of(pagina("TEXTO", "Da equipe", List.of()))).path("id").asString();
        new TransactionTemplate(transacoes).executeWithoutResult(status -> {
            banco.queryForList("select id from post_editorial where id = ?::uuid for no key update", id);
            emOutraThread(() -> {
                anonimizar();
                return null;
            }).orTimeout(20, TimeUnit.SECONDS).join();
        });
    }

    @Test
    void anonimizarDuranteORefazerNaoErraAPagina() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao()), pagina("TEXTO", "Da equipe", List.of())));
        String id = salvo.path("id").asString();
        CountDownLatch chegou = new CountDownLatch(1);
        CountDownLatch liberar = new CountDownLatch(1);
        ProvedorDoAgenteDeTeste.FLUXOS.add((pedido, aoTexto) -> {
            chegou.countDown();
            try {
                assertThat(liberar.await(20, TimeUnit.SECONDS)).isTrue();
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
            aoTexto.accept("{\"tipo\":\"TEXTO\",\"titulo\":\"Outro texto\"}");
            return ProvedorDoAgenteDeTeste.texto("");
        });
        api.post("/posts/" + id + "/paginas/1/refazer", treinador,
                Map.of("chave", UUID.randomUUID(), "versao", salvo.path("versao").asLong()), 200);
        assertThat(chegou.await(20, TimeUnit.SECONDS)).isTrue();
        anonimizar();
        liberar.countDown();

        await().until(() -> !"GERANDO".equals(situacaoDaGeracao(id)));
        assertThat(situacaoDaGeracao(id)).isEqualTo("CONCLUIDA");
        JsonNode paginas = api.get("/posts/" + id, treinador, 200).path("documento").path("paginas");
        assertThat(paginas).hasSize(2);
        assertThat(paginas.get(1).path("titulo").asString()).isEqualTo("Outro texto");
        assertThat(guardado(id)).doesNotContain("Gostei muito");
    }

    @Test
    void anonimizarEntreOPedidoEAReservaNaoDevolveOTexto() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(pagina("TEXTO", "Da equipe", List.of()), doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();
        doAnswer(chamada -> {
            emOutraThread(() -> {
                anonimizar();
                return null;
            }).get(20, TimeUnit.SECONDS);
            return chamada.callRealMethod();
        }).when(creditos).ocuparTurno();
        // Uma página chega e a resposta é cortada: a geração falha e o post volta ao que era.
        ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(
                ProvedorDoAgenteDeTeste.texto("{\"tipo\":\"TEXTO\",\"titulo\":\"Outro texto\"}").conteudo(), "max_tokens",
                ProvedorDoAgenteDeTeste.USO));
        api.post("/posts/" + id + "/paginas/0/refazer", treinador,
                Map.of("chave", UUID.randomUUID(), "versao", salvo.path("versao").asLong()), 200);

        await().until(() -> "FALHOU".equals(situacaoDaGeracao(id)));
        assertThat(guardado(id)).contains("Da equipe").doesNotContain("Gostei muito").doesNotContain(aluna.atualizacao());
    }

    @Test
    void origemNovaPedeAConfirmacaoDoTrecho() throws Exception {
        autorizar(aluna, true);
        Map<String, Object> semConfirmar = corpo(null, List.of(doAluno(aluna.atualizacao())));
        semConfirmar.remove("trechoConferido");
        assertThat(api.post("/posts", treinador, semConfirmar, 422).path("codigo").asString())
                .isEqualTo("FEEDBACK_EM_POST_SEM_CONFIRMACAO");
        semConfirmar.put("trechoConferido", false);
        api.post("/posts", treinador, semConfirmar, 422);

        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao())));
        String id = salvo.path("id").asString();
        // A origem que o post já tinha não pede de novo.
        Map<String, Object> deNovo = corpo(salvo.path("versao").asLong(), List.of(doAluno(aluna.atualizacao())));
        deNovo.remove("trechoConferido");
        long versao = api.put("/posts/" + id, treinador, deNovo, 200).path("versao").asLong();

        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        Map<String, Object> comOutra = corpo(versao, List.of(doAluno(aluna.atualizacao(), outra.atualizacao())));
        comOutra.remove("trechoConferido");
        api.put("/posts/" + id, treinador, comOutra, 422);
        comOutra.put("trechoConferido", true);
        api.put("/posts/" + id, treinador, comOutra, 200);
    }

    @Test
    void tituloRepetidoNaoPassaAOrigemDeUmaPaginaAOutra() throws Exception {
        autorizar(aluna, true);
        Aluna outra = alunaComAtualizacao("Zuleica Fictícia");
        autorizar(outra, true);
        List<Map<String, Object>> enviadas = List.of(
                pagina("FEEDBACKS", "O que dizem", List.of("Gostei muito do mês"), aluna.atualizacao()),
                pagina("FEEDBACKS", "O que dizem", List.of("Rendi mais no treino"), outra.atualizacao()),
                pagina("TEXTO", "O que dizem", List.of("Só da equipe")));
        JsonNode salvo = criar(treinador, 200, enviadas);

        JsonNode paginas = api.put("/posts/" + salvo.path("id").asString(), treinador,
                corpo(salvo.path("versao").asLong(), enviadas), 200).path("documento").path("paginas");
        assertThat(paginas.get(0).path("origens")).hasSize(1);
        assertThat(paginas.get(1).path("origens")).hasSize(1);
        assertThat(paginas.get(2).path("origens")).isEmpty();
    }

    @Test
    void textoQueVoltaNoTituloDaColunaHerdaAOrigem() throws Exception {
        autorizar(aluna, true);
        JsonNode salvo = criar(treinador, 200, List.of(doAluno(aluna.atualizacao())));
        Map<String, Object> colunada = pagina("COMPARACAO", "Antes e depois", List.of());
        colunada.put("colunas", List.of(Map.of("titulo", "Gostei muito do mês", "itens", List.of()),
                Map.of("titulo", "Outra", "itens", List.of())));

        JsonNode paginas = api.put("/posts/" + salvo.path("id").asString(), treinador,
                corpo(salvo.path("versao").asLong(), List.of(colunada)), 200).path("documento").path("paginas");
        assertThat(paginas.get(0).path("origens").toString()).contains(aluna.atualizacao());
    }
}
