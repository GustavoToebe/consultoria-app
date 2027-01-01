package br.com.treinos.api.pastas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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

/** "Mover para outra pasta" ({@code POST /planos-{treino|dieta|mobilidade}/{id}/mover}). Dados fictícios. */
@AutoConfigureMockMvc
class MoverPlanoIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private String origem;
    private String destino;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno Fictício");
        treino = ApiDeTeste.treino();
        origem = pasta(aluno, "Origem", hoje.minusDays(30), hoje.plusDays(10));
        destino = pasta(aluno, "Destino", hoje.minusDays(20), hoje.plusDays(40));
    }

    private String pasta(UUID doAluno, String titulo, LocalDate inicio, LocalDate fim) throws Exception {
        return api.post("/alunos/" + doAluno + "/pastas", treinador,
                Map.of("titulo", titulo, "inicio", inicio.toString(), "fim", fim.toString()), 200).path("id").asString();
    }

    /** Plano na pasta, com rascunho salvo; devolve o {@code plano} (id e versão do lock). */
    private JsonNode plano(String tipo, String pasta, Object conteudo) throws Exception {
        JsonNode p = api.post("/alunos/" + aluno + "/planos-" + tipo, treinador, Map.of("titulo", "Plano", "pastaId", pasta), 200);
        return api.put("/planos-" + tipo + "/" + p.at("/plano/id").asString() + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", conteudo, p.at("/plano/versao").asLong()), 200).path("plano");
    }

    private JsonNode treinoPublicado(String pasta) throws Exception {
        JsonNode p = plano("treino", pasta, treino.conteudo());
        return api.post("/planos-treino/" + p.path("id").asString() + "/publicar", treinador,
                Map.of("versao", p.path("versao").asLong(), "confirmarAvisos", true), 200).path("plano");
    }

    private JsonNode mover(String tipo, JsonNode plano, String para, JsonNode login, int esperado) throws Exception {
        return api.post("/planos-" + tipo + "/" + plano.path("id").asString() + "/mover", login,
                corpo(para, plano.path("versao").asLong()), esperado);
    }

    /** O pedido como a tela o monta: o período é o que a pasta tem agora. */
    private Map<String, Object> corpo(String para, long versao) {
        Map<String, Object> corpo = new HashMap<>(Map.of("pastaId", para, "versao", versao));
        banco.query("select inicio, fim from pasta_plano where id = ?::uuid", linha -> {
            corpo.put("inicio", linha.getString(1));
            corpo.put("fim", linha.getString(2));
        }, para);
        return corpo;
    }

    private JsonNode mover(String tipo, JsonNode plano, String para, int esperado) throws Exception {
        return mover(tipo, plano, para, treinador, esperado);
    }

    private Map<String, Object> linha(String tabela, JsonNode plano) {
        return banco.queryForMap("select pasta_id, inicio, fim, ativo, versao, versao_publicada, versao_liberada, publicado_em, "
                + "titulo, rascunho::text as rascunho from " + tabela + " where id = ?::uuid", plano.path("id").asString());
    }

    private void comPermissoes(String... codigos) {
        String usuario = treinador.path("usuario").path("id").asString();
        banco.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Assistente'", usuario);
        banco.update("delete from perfil_permissao where perfil_id = (select perfil_id from usuario where id = ?::uuid)", usuario);
        for (String codigo : codigos) {
            banco.update("insert into perfil_permissao(perfil_id, codigo) select perfil_id, ? from usuario where id = ?::uuid",
                    codigo, usuario);
        }
    }

    /** A confirmação do mover avisa quando a pasta de origem já tem atualização respondida, mesmo sem ATUALIZACAO_LER. */
    @Test
    void aListaDePastasDizSeJaHaAtualizacaoRespondida() throws Exception {
        // O formulário só abre na véspera: a pasta vence hoje.
        String venceHoje = pasta(aluno, "Vence hoje", hoje.minusDays(10), hoje);
        treinoPublicado(venceHoje);
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        assertThat(respondida(venceHoje)).isFalse();

        JsonNode atual = api.get("/aluno/atualizacao", login, 200);
        api.post("/aluno/atualizacao/enviar", login, Map.of("pastaId", venceHoje, "questionarioVersaoId",
                atual.path("questionarioVersaoId").asString(), "respostas",
                Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6)), 200);

        assertThat(respondida(venceHoje)).isTrue();
        assertThat(respondida(destino)).isFalse();
    }

    private boolean respondida(String pasta) throws Exception {
        for (JsonNode p : api.get("/alunos/" + aluno + "/pastas", treinador, 200)) {
            if (p.path("id").asString().equals(pasta)) {
                assertThat(p.path("atualizacaoRespondida").isBoolean()).isTrue();
                return p.path("atualizacaoRespondida").asBoolean();
            }
        }
        throw new AssertionError("Pasta fora da lista: " + pasta);
    }

    @Test
    void destinoQueMudouDePeriodoDepoisDaConfirmacaoDa409() throws Exception {
        JsonNode p = plano("treino", origem, treino.conteudo());
        var mostrado = corpo(destino, p.path("versao").asLong());
        banco.update("update pasta_plano set fim = fim + 1 where id = ?::uuid", destino);
        assertThat(api.post("/planos-treino/" + p.path("id").asString() + "/mover", treinador, mostrado, 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(linha("plano_treino", p).get("pasta_id")).hasToString(origem);
    }

    @Test
    void oMesmoPlanoMudaDePastaEDePeriodoSemTocarEmVersaoPublicacaoNemEmUso() throws Exception {
        JsonNode publicado = treinoPublicado(origem);
        var antes = linha("plano_treino", publicado);

        JsonNode resposta = mover("treino", publicado, destino, 200);

        var depois = linha("plano_treino", publicado);
        assertThat(depois.get("pasta_id").toString()).isEqualTo(destino);
        assertThat(depois.get("inicio").toString()).isEqualTo(hoje.minusDays(20).toString());
        assertThat(depois.get("fim").toString()).isEqualTo(hoje.plusDays(40).toString());
        for (String coluna : List.of("ativo", "versao_publicada", "versao_liberada", "publicado_em", "titulo", "rascunho")) {
            assertThat(depois.get(coluna)).as(coluna).isEqualTo(antes.get(coluna));
        }
        assertThat(resposta.at("/plano/pastaId").asString()).isEqualTo(destino);
        assertThat(resposta.at("/plano/rascunhoAlteradoDepoisDePublicar").asBoolean()).isTrue();
        assertThat(resposta.at("/plano/versao").asLong()).isGreaterThan(publicado.path("versao").asLong());
        assertThat(resposta.path("origemVazia").asBoolean()).isTrue();
        assertThat(banco.queryForList("select resumo from auditoria where acao = 'PLANO_MOVIDO' and entidade_id = ?::uuid",
                String.class, publicado.path("id").asString())).containsExactly("Moveu um plano para outra pasta.");

        // O aluno vê o mesmo plano publicado na pasta de destino.
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        assertThat(api.get("/aluno/pastas/" + destino, login, 200).path("treino").isNull()).isFalse();
        api.get("/aluno/pastas/" + origem, login, 404);
        // Duas abas: a segunda tem a versão velha.
        assertThat(mover("treino", publicado, origem, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
    }

    @Test
    void periodoIgualNaoViraAlteracaoAPublicar() throws Exception {
        String gemea = pasta(aluno, "Mesmo período", hoje.minusDays(30), hoje.plusDays(10));
        JsonNode publicado = treinoPublicado(origem);

        JsonNode resposta = mover("treino", publicado, gemea, 200);

        assertThat(resposta.at("/plano/rascunhoAlteradoDepoisDePublicar").asBoolean()).isFalse();
    }

    @Test
    void dietaEMobilidadeMovemEAOrigemSoFicaVaziaNoUltimo() throws Exception {
        JsonNode dieta = api.post("/alunos/" + aluno + "/planos-dieta", treinador, Map.of("titulo", "Dieta", "pastaId", origem), 200)
                .path("plano");
        JsonNode mobilidade = plano("mobilidade", origem, ApiDeTeste.mobilidade().conteudo());

        assertThat(mover("dieta", dieta, destino, 200).path("origemVazia").asBoolean()).isFalse();
        assertThat(mover("mobilidade", mobilidade, destino, 200).path("origemVazia").asBoolean()).isTrue();
        assertThat(linha("plano_dieta", dieta).get("pasta_id").toString()).isEqualTo(destino);
        assertThat(linha("plano_mobilidade", mobilidade).get("pasta_id").toString()).isEqualTo(destino);
    }

    @Test
    void destinoDeOutroAlunoOutraConsultoriaArquivadoFinalizadoOuIgualNaoMudaNada() throws Exception {
        JsonNode p = plano("treino", origem, treino.conteudo());
        var antes = linha("plano_treino", p);
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        String doOutroAluno = pasta(outroAluno, "Do outro", hoje, hoje.plusDays(10));
        JsonNode deFora = api.novoTreinador();
        UUID alunoDeFora = api.criarAluno(deFora, "Aluno de fora");
        String pastaDeFora = api.post("/alunos/" + alunoDeFora + "/pastas", deFora, Map.of("titulo", "Fora"), 200).path("id").asString();
        String arquivada = pasta(aluno, "Arquivada", hoje, hoje.plusDays(10));
        api.delete("/pastas/" + arquivada, treinador, 204);
        String finalizada = pasta(aluno, "Finalizada", hoje, hoje.plusDays(10));
        api.post("/pastas/" + finalizada + "/finalizar", treinador, Map.of(), 200);

        mover("treino", p, doOutroAluno, 404);
        mover("treino", p, pastaDeFora, 404);
        mover("treino", p, arquivada, 404);
        mover("treino", p, UUID.randomUUID().toString(), 404);
        mover("treino", p, destino, deFora, 404); // o plano é de outra consultoria
        mover("treino", p, pastaDeFora, deFora, 404);
        mover("dieta", p, destino, 404); // o id não é de uma dieta
        assertThat(mover("treino", p, finalizada, 409).path("codigo").asString()).isEqualTo("PASTA_JA_FINALIZADA");
        mover("treino", p, origem, 400);

        assertThat(linha("plano_treino", p)).isEqualTo(antes);
    }

    @Test
    void planoAgendadoNaoMoveEExcluidoDaListaDa404() throws Exception {
        JsonNode p = plano("treino", origem, treino.conteudo());
        JsonNode agendado = api.post("/planos-treino/" + p.path("id").asString() + "/publicar", treinador,
                Map.of("versao", p.path("versao").asLong(), "confirmarAvisos", true, "liberarEm", hoje.plusDays(2).toString()), 200)
                .path("plano");

        JsonNode erro = mover("treino", agendado, destino, 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("PLANO_AGENDADO");
        assertThat(erro.path("message").asString()).contains("Liberar agora");
        assertThat(linha("plano_treino", p).get("pasta_id").toString()).isEqualTo(origem);

        api.delete("/planos-treino/" + p.path("id").asString(), treinador, 204);
        mover("treino", agendado, destino, 404);
    }

    @Test
    void pedeAPermissaoDaPastaEADoTipo() throws Exception {
        JsonNode t = plano("treino", origem, treino.conteudo());
        JsonNode d = api.post("/alunos/" + aluno + "/planos-dieta", treinador, Map.of("titulo", "Dieta", "pastaId", origem), 200)
                .path("plano");

        comPermissoes("ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "DIETA_ALTERAR");
        mover("treino", t, destino, 403);
        comPermissoes("ALUNO_LER", "PASTA_ALTERAR", "DIETA_ALTERAR");
        mover("treino", t, destino, 403);
        comPermissoes("ALUNO_LER", "PASTA_ALTERAR", "TREINO_ALTERAR");
        mover("dieta", d, destino, 403);
        comPermissoes("ALUNO_LER", "PASTA_ALTERAR", "TREINO_ALTERAR", "DIETA_ALTERAR");
        mover("treino", t, destino, 200);
        mover("dieta", d, destino, 200);
    }

    @Test
    void comATravaDosProprios404NoAlunoDeOutroResponsavel() throws Exception {
        JsonNode p = plano("treino", origem, treino.conteudo());
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Só os meus", "permissoes",
                Set.of("ALUNO_LER", "PASTA_ALTERAR", "TREINO_LER", "TREINO_ALTERAR"), "soAlunosProprios", true), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        mover("treino", p, destino, membro, 404);

        assertThat(linha("plano_treino", p).get("pasta_id").toString()).isEqualTo(origem);
    }

    /** O índice das versões guarda a pasta: sem esquecê-lo, a marca de plano anterior leria a pasta de antes. */
    @Test
    void depoisDeMoverAMarcaDePlanoAnteriorLeAPastaNova() throws Exception {
        treinoPublicado(origem);
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        String versao = api.get("/aluno/painel", login, 200).at("/treino/versaoId").asString();
        enviar(login, versao, hoje.minusDays(8)); // aquece o índice
        JsonNode plano = api.get("/alunos/" + aluno + "/planos-treino", treinador, 200).get(0);
        mover("treino", plano, destino, 200);
        api.post("/pastas/" + origem + "/finalizar", treinador, Map.of(), 200);
        banco.update("update pasta_plano set concluida_em = now() - interval '3 days' where id = ?::uuid", origem);

        assertThat(enviar(login, versao, hoje.minusDays(1)).at("/resultados/0/situacao").asString()).isEqualTo("ACEITO");
        assertThat(banco.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid and plano_anterior",
                Integer.class, aluno)).isZero();
    }

    private JsonNode enviar(JsonNode login, String versao, LocalDate data) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", versao);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("serieUid", treino.wsUid().toString());
        r.put("data", data.toString());
        r.put("carga", "30");
        r.put("repeticoes", 5);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return api.post("/aluno/execucoes/lote", login, Map.of("registros", List.of(r)), 200);
    }

    @Test
    void excluirSomenteVaziaRecusaPastaComPlano() throws Exception {
        JsonNode p = plano("treino", origem, treino.conteudo());

        assertThat(api.delete("/pastas/" + origem + "?somenteVazia=true", treinador, 409).path("codigo").asString())
                .isEqualTo("PASTA_COM_PLANOS");
        assertThat(banco.queryForObject("select arquivado from plano_treino where id = ?::uuid", Boolean.class,
                p.path("id").asString())).isFalse();

        mover("treino", p, destino, 200);
        api.delete("/pastas/" + origem + "?somenteVazia=true", treinador, 204);
        assertThat(banco.queryForObject("select arquivado from pasta_plano where id = ?::uuid", Boolean.class, origem)).isTrue();
    }
}
