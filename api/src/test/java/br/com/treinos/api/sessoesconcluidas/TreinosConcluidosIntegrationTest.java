package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /treinos-concluidos} (Frente 5): a lista do quadro "Concluídos" do Início. O total sem filtro é sempre o número do
 * cartão ({@code sessoesConcluidas7Dias} do {@code GET /painel}) para o mesmo escopo; aluno fora do alcance (outra consultoria,
 * inativo, de outro responsável em "Meus") não aparece. A suíte liga o retorno; o 503 desligado está em
 * {@code RetornoDesligadoIntegrationTest}. Só dados fictícios.
 */
@AutoConfigureMockMvc
class TreinosConcluidosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode membro;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    private record AlunoLogado(UUID id, JsonNode login, String versaoId, ApiDeTeste.TreinoDeTeste treino) { }

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        membro = membroCom(Set.of("PAINEL_VER", "ALUNO_LER", "REGISTRO_LER"));
    }

    @Test
    void totalDaListaEONumeroDoCartaoParaOMesmoEscopo() throws Exception {
        AlunoLogado doAdmin = logado(aluno(admin, "Aluno Fictício Ana"));
        AlunoLogado doMembro = logado(aluno(membro, "Aluno Fictício Bruno"));
        AlunoLogado inativo = logado(aluno(admin, "Aluno Fictício Inativo"));
        concluir(doAdmin, hoje, 3600L);
        concluir(doAdmin, hoje.minusDays(6), null);       // o 7º dia da janela: entra
        concluir(doAdmin, hoje.minusDays(7), null);       // fora da janela
        reabrir(doAdmin, hoje.minusDays(3));               // reaberta: não conta
        concluir(doMembro, hoje.minusDays(1), null);
        concluir(inativo, hoje, null);
        jdbc.update("update aluno set ativo = false where id = ?", inativo.id());
        JsonNode outra = api.novoTreinador();
        AlunoLogado deFora = logado(api.criarAluno(outra, "Aluno Fictício de Fora"), outra);
        concluir(deFora, hoje, null);

        for (JsonNode quem : List.of(admin, membro)) {
            for (boolean meus : List.of(false, true)) {
                long cartao = api.get("/painel?meus=" + meus, quem, 200).path("sessoesConcluidas7Dias").asLong();
                JsonNode lista = api.get("/treinos-concluidos?meus=" + meus, quem, 200);
                assertThat(lista.path("total").asLong()).as("total, meus=" + meus).isEqualTo(cartao);
                assertThat(lista.path("totalDoPeriodo").asLong()).isEqualTo(cartao);
            }
        }
        assertThat(api.get("/treinos-concluidos", admin, 200).path("total").asLong()).isEqualTo(3);
        assertThat(api.get("/treinos-concluidos?meus=true", admin, 200).path("total").asLong()).isEqualTo(2);
        assertThat(api.get("/treinos-concluidos?meus=true", membro, 200).path("total").asLong()).isEqualTo(1);

        JsonNode lista = api.get("/treinos-concluidos", admin, 200);
        assertThat(lista.path("de").asString()).isEqualTo(hoje.minusDays(6).toString());
        assertThat(lista.path("ate").asString()).isEqualTo(hoje.toString());
        // Mais recente primeiro; ninguém de fora do escopo, nem nas opções do filtro de aluno.
        assertThat(lista.path("itens").valueStream().map(i -> i.path("sessao").path("data").asString()))
                .containsExactly(hoje.toString(), hoje.minusDays(1).toString(), hoje.minusDays(6).toString());
        assertThat(lista.path("itens").valueStream().map(i -> i.path("aluno").path("nome").asString()))
                .doesNotContain("Aluno Fictício Inativo", "Aluno Fictício de Fora");
        assertThat(lista.path("alunos").valueStream().map(a -> a.path("nome").asString()))
                .containsExactly("Aluno Fictício Ana", "Aluno Fictício Bruno");

        // Filtro de aluno fora do alcance: lista vazia, sem 403/404 que confirme que ele existe.
        assertThat(api.get("/treinos-concluidos?alunoId=" + deFora.id(), admin, 200).path("total").asLong()).isZero();
        assertThat(api.get("/treinos-concluidos?alunoId=" + inativo.id(), admin, 200).path("total").asLong()).isZero();
        assertThat(api.get("/treinos-concluidos?meus=true&alunoId=" + doAdmin.id(), membro, 200).path("total").asLong()).isZero();
        assertThat(api.get("/treinos-concluidos?alunoId=" + doAdmin.id(), membro, 200).path("total").asLong()).isEqualTo(2);
        // Outra consultoria não vê nada daqui.
        assertThat(api.get("/treinos-concluidos", outra, 200).path("total").asLong()).isEqualTo(1);

        // Trava "só os próprios alunos": mesmo pedindo Todos, a lista e o cartão ficam nos alunos dele.
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado " + UUID.randomUUID(), "soAlunosProprios", true,
                "permissoes", Set.of("PAINEL_VER", "ALUNO_LER", "REGISTRO_LER")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro travado fictício",
                "email", ApiDeTeste.emailUnico("travado"), "perfilId", perfil), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        concluir(logado(aluno(travado, "Aluno Fictício do Travado")), hoje, null);
        JsonNode doTravado = api.get("/treinos-concluidos?meus=false", travado, 200);
        assertThat(doTravado.path("total").asLong()).isEqualTo(1)
                .isEqualTo(api.get("/painel?meus=false", travado, 200).path("sessoesConcluidas7Dias").asLong());
        assertThat(doTravado.path("itens").get(0).path("aluno").path("nome").asString()).isEqualTo("Aluno Fictício do Travado");
        // Com a trava, aluno de outro membro pedido pelo id: lista vazia, sem 403/404.
        JsonNode deOutro = api.get("/treinos-concluidos?alunoId=" + doMembro.id(), travado, 200);
        assertThat(deOutro.path("total").asLong()).isZero();
        assertThat(deOutro.path("itens")).isEmpty();
    }

    @Test
    void linhaTrazSessaoSeriesRecordesENotaEOsFiltrosRecortam() throws Exception {
        AlunoLogado ana = logado(aluno(admin, "Aluno Fictício Ana Recorde"));
        AlunoLogado bia = logado(aluno(admin, "Aluno Fictício Bia"));
        enviarSeries(ana, List.of(
                serie(ana, ana.treino().wsUid(), hoje.minusDays(20), "60", 10),
                serie(ana, ana.treino().wsUid(), hoje.minusDays(2), "65", 10),
                serie(ana, ana.treino().backOffUid(), hoje.minusDays(2), "50", 8)));
        concluir(ana, hoje.minusDays(2), 3000L);
        concluir(ana, hoje, null);
        enviarNota(ana, hoje, "Nota fictícia");
        concluir(bia, hoje.minusDays(1), null);

        JsonNode todos = api.get("/treinos-concluidos", admin, 200);
        assertThat(todos.path("total").asLong()).isEqualTo(3);
        JsonNode comRecorde = api.get("/treinos-concluidos?comRecorde=true", admin, 200);
        assertThat(comRecorde.path("total").asLong()).isEqualTo(1);
        assertThat(comRecorde.path("totalDoPeriodo").asLong()).isEqualTo(3);
        JsonNode linha = comRecorde.path("itens").get(0);
        assertThat(linha.path("aluno").path("id").asString()).isEqualTo(ana.id().toString());
        assertThat(linha.path("sessao").path("sessaoNome").asString()).isEqualTo("Segunda - Costas");
        assertThat(linha.path("sessao").path("duracaoSegundos").asInt()).isEqualTo(3000);
        assertThat(linha.path("sessaoDiaSemana").asInt()).isEqualTo(1);
        assertThat(linha.path("seriesFeitas").asLong()).isEqualTo(2);
        assertThat(linha.path("seriesPrevistas").asInt()).isEqualTo(2); // o feeder do treino de teste não conta
        assertThat(linha.path("recordes")).hasSize(1);
        assertThat(linha.path("recordes").get(0).path("exercicioNome").asString()).isEqualTo("Remada baixa na polia");
        assertThat(linha.path("recordes").get(0).path("recordes").valueStream().map(r -> r.path("tipo").asString()))
                .containsExactly("MAIOR_CARGA", "MAIOR_VOLUME");
        assertThat(linha.path("comObservacao").asBoolean()).isFalse();

        JsonNode comObservacao = api.get("/treinos-concluidos?comObservacao=true", admin, 200);
        assertThat(comObservacao.path("total").asLong()).isEqualTo(1);
        assertThat(comObservacao.path("itens").get(0).path("sessao").path("data").asString()).isEqualTo(hoje.toString());
        assertThat(comObservacao.path("itens").get(0).path("comObservacao").asBoolean()).isTrue();
        assertThat(comObservacao.path("itens").get(0).path("sessao").path("comNota").asBoolean()).isTrue();

        String tag = api.post("/tags-de-alunos", admin, Map.of("nome", "Tag fictícia", "cor", "#6B7280"), 200).path("id").asString();
        api.put("/alunos/" + bia.id() + "/tags", admin, Map.of("tagIds", List.of(tag)), 200);
        JsonNode daTag = api.get("/treinos-concluidos?tagId=" + tag, admin, 200);
        assertThat(daTag.path("total").asLong()).isEqualTo(1);
        assertThat(daTag.path("itens").get(0).path("aluno").path("id").asString()).isEqualTo(bia.id().toString());
        // Tag de outra consultoria não acha ninguém daqui.
        String tagDeFora = api.post("/tags-de-alunos", api.novoTreinador(), Map.of("nome", "Tag fictícia", "cor", "#6B7280"), 200).path("id").asString();
        assertThat(api.get("/treinos-concluidos?tagId=" + tagDeFora, admin, 200).path("total").asLong()).isZero();

        // Paginação: a mesma ordem, uma página por vez, e o total não muda.
        JsonNode p0 = api.get("/treinos-concluidos?tamanho=2&pagina=0", admin, 200);
        JsonNode p1 = api.get("/treinos-concluidos?tamanho=2&pagina=1", admin, 200);
        assertThat(p0.path("itens")).hasSize(2);
        assertThat(p1.path("itens")).hasSize(1);
        assertThat(p1.path("total").asLong()).isEqualTo(3);
        assertThat(p1.path("itens").get(0).path("sessao").path("data").asString()).isEqualTo(hoje.minusDays(2).toString());
    }

    /** Sem filtro, recordes e notas são calculados só para os alunos da página: o resultado tem de ser o mesmo do recorte inteiro. */
    @Test
    void recordesEObservacaoCertosEmQualquerPaginaComESemFiltro() throws Exception {
        AlunoLogado ana = logado(aluno(admin, "Aluno Fictício Ana Páginas"));
        AlunoLogado bia = logado(aluno(admin, "Aluno Fictício Bia Páginas"));
        enviarSeries(ana, List.of(
                serie(ana, ana.treino().wsUid(), hoje.minusDays(20), "60", 10),
                serie(ana, ana.treino().wsUid(), hoje.minusDays(3), "65", 10),   // recorde
                serie(ana, ana.treino().wsUid(), hoje.minusDays(1), "60", 8)));  // abaixo do de 3 dias atrás: sem recorde
        concluir(ana, hoje.minusDays(3), null);
        concluir(ana, hoje.minusDays(1), null);
        concluir(ana, hoje, null);
        enviarNota(ana, hoje.minusDays(3), "Nota fictícia");
        enviarNota(ana, hoje, "Nota fictícia");
        concluir(bia, hoje.minusDays(2), null);

        // Ordem: hoje (Ana, nota), -1 (Ana), -2 (Bia), -3 (Ana, recorde e nota). Uma linha por página.
        JsonNode p1 = linhaDaPagina("", 1, 4);
        assertThat(p1.path("sessao").path("data").asString()).isEqualTo(hoje.minusDays(1).toString());
        assertThat(p1.path("recordes")).isEmpty();
        assertThat(p1.path("comObservacao").asBoolean()).isFalse();
        JsonNode p2 = linhaDaPagina("", 2, 4);
        assertThat(p2.path("aluno").path("id").asString()).isEqualTo(bia.id().toString());
        assertThat(p2.path("recordes")).isEmpty();
        assertThat(p2.path("comObservacao").asBoolean()).isFalse();
        JsonNode p3 = linhaDaPagina("", 3, 4);
        assertThat(p3.path("sessao").path("data").asString()).isEqualTo(hoje.minusDays(3).toString());
        assertThat(p3.path("recordes")).hasSize(1);
        assertThat(p3.path("comObservacao").asBoolean()).isTrue();
        assertThat(linhaDaPagina("", 0, 4).path("comObservacao").asBoolean()).isTrue();

        // Com os filtros: o total é o do recorte inteiro e a linha da página 2 vem igual.
        JsonNode obs = linhaDaPagina("&comObservacao=true", 1, 2);
        assertThat(obs.path("sessao").path("data").asString()).isEqualTo(hoje.minusDays(3).toString());
        assertThat(obs.path("recordes")).hasSize(1);
        assertThat(obs.path("comObservacao").asBoolean()).isTrue();
        assertThat(linhaDaPagina("&comRecorde=true", 0, 1).path("comObservacao").asBoolean()).isTrue();
        JsonNode recordeP1 = api.get("/treinos-concluidos?comRecorde=true&tamanho=1&pagina=1", admin, 200);
        assertThat(recordeP1.path("total").asLong()).isEqualTo(1);
        assertThat(recordeP1.path("itens")).isEmpty();
        assertThat(linhaDaPagina("&comRecorde=true&comObservacao=true", 0, 1).path("recordes")).hasSize(1);
    }

    @Test
    void sessaoSemDiaFixoSaiSoComONomeETamanhoAcimaDoMaximoECortado() throws Exception {
        ApiDeTeste.TreinoDeTeste t = ApiDeTeste.treino();
        ConteudoTreino.Sessao comDia = t.conteudo().sessoes().get(0);
        ConteudoTreino semDia = new ConteudoTreino("Objetivo fictício", null, List.of(new ConteudoTreino.Sessao(comDia.uid(), "Treino A",
                null, "TREINO", null, null, null, comDia.exercicios())));
        AlunoLogado ana = logado(aluno(admin, "Aluno Fictício Sem Dia"), admin,
                new ApiDeTeste.TreinoDeTeste(semDia, t.sessaoUid(), t.exercicioUid(), t.exercicioId(), t.fsUid(), t.wsUid(), t.backOffUid()));
        concluir(ana, hoje, null);

        JsonNode lista = api.get("/treinos-concluidos?tamanho=500", admin, 200);
        assertThat(lista.path("tamanho").asInt()).isEqualTo(50);
        JsonNode linha = lista.path("itens").get(0);
        assertThat(linha.path("sessao").path("sessaoNome").asString()).isEqualTo("Treino A");
        assertThat(linha.path("sessaoDiaSemana").isNull()).isTrue();
        assertThat(linha.path("seriesPrevistas").asInt()).isEqualTo(2); // o feeder do treino de teste não conta
    }

    /** A única linha da página {@code pagina} (tamanho 1), conferindo o total com os {@code filtros}. */
    private JsonNode linhaDaPagina(String filtros, int pagina, long total) throws Exception {
        JsonNode r = api.get("/treinos-concluidos?tamanho=1&pagina=" + pagina + filtros, admin, 200);
        assertThat(r.path("total").asLong()).isEqualTo(total);
        assertThat(r.path("totalDoPeriodo").asLong()).isEqualTo(4);
        assertThat(r.path("itens")).hasSize(1);
        return r.path("itens").get(0);
    }

    /**
     * D15 (14/12): observação = nota com texto ou comentário geral com texto. Sem {@code ALUNO_SENSIVEL_LER} o comentário não conta
     * no selo, no filtro nem no total, para não deixar inferir que ele existe.
     */
    @Test
    void observacaoContaONotaEOComentarioGeralEORestritoSoANota() throws Exception {
        AlunoLogado ana = logado(aluno(admin, "Aluno Fictício Observação"));
        concluir(ana, hoje, null);                                          // só nota
        enviarNota(ana, hoje, "Nota fictícia");
        concluir(ana, hoje.minusDays(1), null, "Comentário fictício");      // só comentário
        concluir(ana, hoje.minusDays(2), null, "Comentário fictício");      // os dois
        enviarNota(ana, hoje.minusDays(2), "Nota fictícia");
        concluir(ana, hoje.minusDays(3), null);                             // nenhum
        concluir(ana, hoje.minusDays(4), null, "   ");                      // comentário só com espaços: nenhum

        JsonNode todos = api.get("/treinos-concluidos", admin, 200);
        assertThat(todos.path("itens").valueStream().map(i -> i.path("comObservacao").asBoolean()))
                .containsExactly(true, true, true, false, false);
        JsonNode filtro = api.get("/treinos-concluidos?comObservacao=true", admin, 200);
        assertThat(filtro.path("total").asLong()).isEqualTo(3);
        assertThat(filtro.path("totalDoPeriodo").asLong()).isEqualTo(5);
        assertThat(filtro.path("itens").valueStream().map(i -> i.path("sessao").path("data").asString()))
                .containsExactly(hoje.toString(), hoje.minusDays(1).toString(), hoje.minusDays(2).toString());

        // Restrito: só a nota conta; o treino só com comentário fica igual ao sem nada.
        JsonNode restrito = api.get("/treinos-concluidos", membro, 200);
        assertThat(restrito.path("itens").valueStream().map(i -> i.path("comObservacao").asBoolean()))
                .containsExactly(true, false, true, false, false);
        assertThat(restrito.path("itens").get(1).path("sessao").path("comentario").isNull()).isTrue();
        JsonNode filtroRestrito = api.get("/treinos-concluidos?comObservacao=true", membro, 200);
        assertThat(filtroRestrito.path("total").asLong()).isEqualTo(2);
        assertThat(filtroRestrito.path("totalDoPeriodo").asLong()).isEqualTo(5);
        assertThat(filtroRestrito.path("itens").valueStream().map(i -> i.path("sessao").path("data").asString()))
                .containsExactly(hoje.toString(), hoje.minusDays(2).toString());
    }

    @Test
    void semRegistroLerOuSemAlunoLerDa403EORestritoNaoLevaComentario() throws Exception {
        AlunoLogado ana = logado(aluno(admin, "Aluno Fictício Restrito"));
        concluir(ana, hoje, null, "Comentário fictício");
        api.get("/treinos-concluidos", membroCom(Set.of("ALUNO_LER")), 403);
        api.get("/treinos-concluidos", membroCom(Set.of("REGISTRO_LER")), 403);
        JsonNode linha = api.get("/treinos-concluidos", membro, 200).path("itens").get(0);
        assertThat(linha.path("sessao").path("restrito").asBoolean()).isTrue();
        assertThat(linha.path("sessao").path("comentario").isNull()).isTrue();
        assertThat(api.get("/treinos-concluidos", admin, 200).path("itens").get(0).path("sessao").path("comentario").asString())
                .isEqualTo("Comentário fictício");
    }

    private JsonNode membroCom(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private UUID aluno(JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome,
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
    }

    private AlunoLogado logado(UUID aluno) throws Exception {
        return logado(aluno, admin);
    }

    private AlunoLogado logado(UUID aluno, JsonNode treinador) throws Exception {
        return logado(aluno, treinador, ApiDeTeste.treino());
    }

    private AlunoLogado logado(UUID aluno, JsonNode treinador, ApiDeTeste.TreinoDeTeste treino) throws Exception {
        api.publicarTreino(treinador, aluno, treino.conteudo());
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        String versaoId = api.get("/aluno/painel", login, 200).path("treino").path("versaoId").asString();
        return new AlunoLogado(aluno, login, versaoId, treino);
    }

    /** Sem comentário geral: com a D15 ele também acende a observação, e os casos de nota ficariam misturados. */
    private void concluir(AlunoLogado a, LocalDate dia, Long duracao) throws Exception {
        concluir(a, dia, duracao, null);
    }

    private void concluir(AlunoLogado a, LocalDate dia, Long duracao, String comentario) throws Exception {
        enviarSessao(a, dia, true, duracao, comentario);
    }

    private void reabrir(AlunoLogado a, LocalDate dia) throws Exception {
        enviarSessao(a, dia, false, null, null);
    }

    private void enviarSessao(AlunoLogado a, LocalDate dia, boolean concluida, Long duracao, String comentario) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", a.versaoId());
        r.put("sessaoUid", a.treino().sessaoUid().toString());
        r.put("data", dia.toString());
        r.put("concluida", concluida);
        r.put("resultado", concluida ? "COMPLETA" : null);
        r.put("duracaoSegundos", duracao);
        r.put("comentario", comentario);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        // Concluir exige série marcada: marca uma só se o teste ainda não mandou nenhuma neste dia (os casos que contam séries as mandam).
        Integer feitas = jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ? and plano_versao_id = ?::uuid "
                + "and sessao_uid = ?::uuid and data = ? and concluida", Integer.class, a.id(), a.versaoId(), a.treino().sessaoUid(), dia);
        if (concluida && feitas != null && feitas == 0) {
            api.marcarSerie(a.login(), a.versaoId(), a.treino(), dia);
        }
        JsonNode resposta = api.post("/aluno/sessoes-concluidas", a.login(), Map.of("registros", List.of(r)), 200);
        assertThat(resposta.path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }

    private Map<String, Object> serie(AlunoLogado a, UUID serieUid, LocalDate data, String carga, int reps) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", a.versaoId());
        r.put("sessaoUid", a.treino().sessaoUid().toString());
        r.put("exercicioUid", a.treino().exercicioUid().toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", data.toString());
        r.put("carga", carga);
        r.put("repeticoes", reps);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    private void enviarSeries(AlunoLogado a, List<Map<String, Object>> registros) throws Exception {
        JsonNode resposta = api.post("/aluno/execucoes/lote", a.login(), Map.of("registros", registros), 200);
        assertThat(resposta.path("resultados").valueStream().map(x -> x.path("situacao").asString())).containsOnly("ACEITO");
    }

    private void enviarNota(AlunoLogado a, LocalDate data, String texto) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", a.versaoId());
        r.put("sessaoUid", a.treino().sessaoUid().toString());
        r.put("exercicioUid", a.treino().exercicioUid().toString());
        r.put("exercicioId", a.treino().exercicioId().toString());
        r.put("data", data.toString());
        r.put("texto", texto);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        JsonNode resposta = api.post("/aluno/notas-de-exercicio", a.login(), Map.of("registros", List.of(r)), 200);
        assertThat(resposta.path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }
}
