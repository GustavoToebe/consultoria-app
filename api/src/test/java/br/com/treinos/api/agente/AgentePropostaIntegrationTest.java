package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import br.com.treinos.api.treino.ConteudoTreino;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

/**
 * Alteração de treino e dieta pelo assistente: o modelo só monta a prévia; quem grava no rascunho é a pessoa, ao confirmar, uma vez,
 * com permissão, carteira e versão do plano relidas. Nunca publica. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgentePropostaIntegrationTest extends AbstractIntegrationTest {

    private static final String NOTA = "Observação fictícia nova, escrita por inteiro para a prévia.";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @MockitoSpyBean private PropostasDoAgente propostas;

    private ApiDeTeste api;
    private JsonNode admin;

    /** Um aluno com treino publicado (o rascunho é igual ao publicado) e a conversa dele. */
    private record Cena(UUID aluno, String plano, ApiDeTeste.TreinoDeTeste treino, String conversa) {
    }

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private void consentir(UUID aluno) throws Exception {
        api.post("/termos/aceite", api.convidarEEntrar(admin, aluno), Map.of("versao", br.com.treinos.api.termos.Termos.VERSAO), 200);
    }

    private String conversa(JsonNode login, UUID aluno) throws Exception {
        return api.post("/agente/conversas", login, aluno == null ? Map.of() : Map.of("alunoId", aluno), 200).path("id").asString();
    }

    private Cena cena(JsonNode login) throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Proposta");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String plano = api.publicarTreino(admin, aluno, treino.conteudo()).at("/plano/id").asString();
        return new Cena(aluno, plano, treino, conversa(login, aluno));
    }

    private String entrada(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return json.writeValueAsString(m);
    }

    /** Uma mensagem em que o modelo pede a ferramenta e depois responde. */
    private JsonNode comFerramenta(JsonNode login, String conversa, String nome, String entradaJson) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), nome, entradaJson),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", "Pedido fictício"), 200);
    }

    private JsonNode proporNota(JsonNode login, Cena c) throws Exception {
        return comFerramenta(login, c.conversa(), "alterar_cabecalho_sessao",
                entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA)).path("proposta");
    }

    private JsonNode plano(String rota, String id) throws Exception {
        return api.get("/" + rota + "/" + id, admin, 200);
    }

    private long versao(String plano) throws Exception {
        return plano("planos-treino", plano).at("/plano/versao").asLong();
    }

    private String confirmar(JsonNode proposta) {
        return "/agente/propostas/" + proposta.path("id").asString() + "/confirmar";
    }

    private JsonNode membroCom(Object perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private long eventos(String acao) throws Exception {
        return api.get("/auditoria?acao=" + acao, admin, 200).path("total").asLong();
    }

    // ---- prévia e confirmação ----

    @Test
    void propostaMostraTudoNaoGravaEConfirmadaUmaVezVaiSoParaORascunho() throws Exception {
        Cena c = cena(admin);
        JsonNode antes = plano("planos-treino", c.plano());

        JsonNode p = proporNota(admin, c);

        assertThat(p.path("situacao").asString()).isEqualTo("ABERTA");
        assertThat(p.path("tipo").asString()).isEqualTo("TREINO");
        assertThat(p.path("aluno").asString()).isEqualTo("Aluno Fictício Proposta");
        assertThat(p.path("diferencas")).hasSize(1);
        assertThat(p.at("/diferencas/0/onde").asString()).isEqualTo("Segunda - Costas");
        assertThat(p.at("/diferencas/0/antes").asString()).doesNotContain(NOTA);
        assertThat(p.at("/diferencas/0/depois").asString()).contains(NOTA, "Segunda - Costas");
        // sem confirmar, nada muda; "sim" escrito no chat não confirma
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Use o botão do cartão."));
        JsonNode sim = api.post("/agente/conversas/" + c.conversa() + "/mensagens", admin, Map.of("texto", "Sim, pode aplicar"), 200);
        assertThat(sim.path("proposta").isNull()).isTrue();
        assertThat(plano("planos-treino", c.plano())).isEqualTo(antes);
        assertThat(jdbc.queryForObject("select modo from agente_mensagem where id = (select mensagem_id from agente_proposta_de_plano"
                + " where id = ?::uuid)", String.class, p.path("id").asString())).isEqualTo("PROPOR");
        // a conversa reaberta traz o mesmo cartão
        assertThat(api.get("/agente/conversas/" + c.conversa(), admin, 200).at("/mensagens/1/proposta/id").asString())
                .isEqualTo(p.path("id").asString());

        JsonNode aplicada = api.post(confirmar(p), admin, null, 200);

        assertThat(aplicada.path("situacao").asString()).isEqualTo("APLICADA");
        JsonNode depois = plano("planos-treino", c.plano());
        assertThat(depois.at("/rascunho/sessoes/0/observacao").asString()).isEqualTo(NOTA);
        assertThat(depois.at("/plano/versaoPublicada").asInt()).isEqualTo(antes.at("/plano/versaoPublicada").asInt());
        assertThat(depois.path("versoes")).hasSize(1);
        assertThat(eventos("AGENTE_PROPOSTA_APLICADA")).isEqualTo(1);
        assertThat(api.get("/auditoria?acao=AGENTE_PROPOSTA_APLICADA", admin, 200).toString()).doesNotContain(NOTA);

        // de novo: mesma resposta, sem gravar; e não dá mais para recusar
        assertThat(api.post(confirmar(p), admin, null, 200).path("alteracaoId")).isEqualTo(aplicada.path("alteracaoId"));
        assertThat(versao(c.plano())).isEqualTo(depois.at("/plano/versao").asLong());
        assertThat(api.post("/agente/propostas/" + p.path("id").asString() + "/recusar", admin, null, 409).path("codigo").asString())
                .isEqualTo("PROPOSTA_JA_USADA");
        // a alteração da proposta vai dentro dela, com o Desfazer de sempre
        JsonNode mensagem = api.get("/agente/conversas/" + c.conversa(), admin, 200).at("/mensagens/1");
        assertThat(mensagem.has("alteracoes")).isFalse();
        api.post("/agente/alteracoes/" + aplicada.path("alteracaoId").asString() + "/desfazer", admin, null, 200);
        assertThat(plano("planos-treino", c.plano()).path("rascunho")).isEqualTo(antes.path("rascunho"));
        assertThat(api.get("/agente/propostas/" + p.path("id").asString(), admin, 200).path("desfeita").asBoolean()).isTrue();
    }

    @Test
    void exportacaoDoAlunoLevaConversasEPropostasSoComoMetadadoESoDele() throws Exception {
        Cena c = cena(admin);
        proporNota(admin, c);
        Cena colega = cena(admin); // outro aluno da mesma consultoria
        proporNota(admin, colega);
        // isolamento: nem com o id dele gravado numa conversa de outra consultoria ela entra
        JsonNode outro = api.novoTreinador();
        String alheia = conversa(outro, null);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Resposta fictícia."));
        api.post("/agente/conversas/" + alheia + "/mensagens", outro, Map.of("texto", "Pedido fictício"), 200);
        jdbc.update("update agente_mensagem set alunos_citados = ?::jsonb where conversa_id = ?::uuid", "[\"" + c.aluno() + "\"]", alheia);

        JsonNode exportado = api.get("/alunos/" + c.aluno() + "/exportacao", admin, 200).path("assistente").path("itens");

        assertThat(exportado.valueStream().map(i -> i.path("tipo").asString())).containsExactly("CONVERSA", "PROPOSTA_DE_TREINO");
        assertThat(exportado.get(1).path("situacao").asString()).isEqualTo("ABERTA");
        String quem = jdbc.queryForObject("select nome from usuario where id = ?::uuid", String.class,
                admin.path("usuario").path("id").asString());
        exportado.forEach(i -> {
            assertThat(i.path("quem").asString()).isEqualTo(quem);
            assertThat(i.path("data").asString()).isNotBlank();
            assertThat(i.propertyNames()).containsExactlyInAnyOrder("tipo", "data", "quem", "situacao");
        });
        assertThat(exportado.toString()).doesNotContain(NOTA, "Pedido fictício");
        api.get("/alunos/" + c.aluno() + "/exportacao", outro, 404);
    }

    @Test
    void confirmacoesSimultaneasGravamUmaVezSo() throws Exception {
        Cena c = cena(admin);
        JsonNode p = proporNota(admin, c);
        long antes = versao(c.plano());
        CountDownLatch largada = new CountDownLatch(1);
        List<Integer> status = new ArrayList<>();
        try (var fila = Executors.newFixedThreadPool(6)) {
            Callable<Integer> pedido = () -> {
                largada.await();
                return mvc.perform(MockMvcRequestBuilders.post(confirmar(p)).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))).andReturn().getResponse().getStatus();
            };
            var futuros = new ArrayList<java.util.concurrent.Future<Integer>>();
            for (int i = 0; i < 6; i++) futuros.add(fila.submit(pedido));
            largada.countDown();
            for (var f : futuros) status.add(f.get());
        }

        assertThat(status).containsOnly(200);
        assertThat(versao(c.plano())).isEqualTo(antes + 1);
        assertThat(jdbc.queryForObject("select count(*) from agente_alteracao where plano_id = ?::uuid", Integer.class, c.plano()))
                .isEqualTo(1);
        assertThat(eventos("AGENTE_PROPOSTA_APLICADA")).isEqualTo(1);
    }

    @Test
    void planoEditadoOuPublicadoDepoisDaPreviaNaoRecebeAProposta() throws Exception {
        Cena c = cena(admin);
        JsonNode editado = proporNota(admin, c);
        JsonNode d = plano("planos-treino", c.plano());
        api.put("/planos-treino/" + c.plano() + "/rascunho", admin,
                ApiDeTeste.rascunho("Mudado na tela", d.path("rascunho"), d.at("/plano/versao").asLong()), 200);
        JsonNode antes = plano("planos-treino", c.plano());

        assertThat(api.post(confirmar(editado), admin, null, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(api.get("/agente/propostas/" + editado.path("id").asString(), admin, 200).path("situacao").asString())
                .isEqualTo("CONFLITO");
        assertThat(plano("planos-treino", c.plano())).isEqualTo(antes);

        JsonNode publicado = proporNota(admin, c);
        api.post("/planos-treino/" + c.plano() + "/publicar", admin, Map.of("versao", versao(c.plano()), "confirmarAvisos", true), 200);
        api.post(confirmar(publicado), admin, null, 409);
        assertThat(plano("planos-treino", c.plano()).at("/rascunho/sessoes/0/observacao").asString("")).isNotEqualTo(NOTA);
    }

    @Test
    void propostaVencidaNaoAplica() throws Exception {
        Cena c = cena(admin);
        JsonNode p = proporNota(admin, c);
        jdbc.update("update agente_proposta_de_plano set expira_em = now() - interval '1 second' where id = ?::uuid",
                p.path("id").asString());
        long antes = versao(c.plano());

        assertThat(api.post(confirmar(p), admin, null, 409).path("codigo").asString()).isEqualTo("PROPOSTA_EXPIRADA");
        assertThat(api.get("/agente/propostas/" + p.path("id").asString(), admin, 200).path("situacao").asString()).isEqualTo("VENCIDA");
        assertThat(versao(c.plano())).isEqualTo(antes);
    }

    @Test
    void recusadaNaoAplicaERecusarDeNovoNaoRepeteOEvento() throws Exception {
        Cena c = cena(admin);
        JsonNode p = proporNota(admin, c);
        String recusar = "/agente/propostas/" + p.path("id").asString() + "/recusar";
        long antes = versao(c.plano());

        assertThat(api.post(recusar, admin, null, 200).path("situacao").asString()).isEqualTo("RECUSADA");
        api.post(recusar, admin, null, 200);
        assertThat(api.post(confirmar(p), admin, null, 409).path("codigo").asString()).isEqualTo("PROPOSTA_JA_USADA");
        assertThat(versao(c.plano())).isEqualTo(antes);
        assertThat(eventos("AGENTE_PROPOSTA_RECUSADA")).isEqualTo(1);
    }

    // ---- acesso ----

    @Test
    void soODonoVeConfirmaERecusa() throws Exception {
        Cena c = cena(admin);
        JsonNode p = proporNota(admin, c);
        String rota = "/agente/propostas/" + p.path("id").asString();
        long antes = versao(c.plano());
        String perfil = jdbc.queryForObject("select id::text from perfil where nome = 'Administrador' and consultoria_id ="
                + " (select consultoria_id from usuario where id = ?::uuid)", String.class, admin.path("usuario").path("id").asString());
        // colega com tudo liberado e outra consultoria: o mesmo 404
        for (JsonNode outro : List.of(membroCom(perfil), api.novoTreinador())) {
            api.get(rota, outro, 404);
            api.post(rota + "/confirmar", outro, null, 404);
            api.post(rota + "/recusar", outro, null, 404);
        }
        assertThat(versao(c.plano())).isEqualTo(antes);
    }

    @Test
    void perderPermissaoOuCarteiraEntreAPreviaEAConfirmacaoNaoGrava() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Treinos fictícios", "permissoes",
                Set.of("AGENTE_USAR", "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR")), 200).path("id").asString();
        JsonNode membro = membroCom(perfil);
        Cena c = cena(membro);
        JsonNode p = proporNota(membro, c);
        long antes = versao(c.plano());

        jdbc.update("update perfil set so_proprios_alunos = true where id = ?::uuid", perfil); // o aluno não é dele
        api.post(confirmar(p), membro, null, 404);
        jdbc.update("update perfil set so_proprios_alunos = false where id = ?::uuid", perfil);
        assertThat(jdbc.update("delete from perfil_permissao where perfil_id = ?::uuid and codigo = 'TREINO_ALTERAR'", perfil))
                .isEqualTo(1);
        api.post(confirmar(p), membro, null, 403);
        api.get("/agente/propostas/" + p.path("id").asString(), membro, 403);

        assertThat(versao(c.plano())).isEqualTo(antes);
        assertThat(jdbc.queryForObject("select situacao from agente_proposta_de_plano where id = ?::uuid", String.class,
                p.path("id").asString())).isEqualTo("ABERTA");
    }

    @Test
    void semPermissaoDeAlterarOuEmConversaGeralNaoHaProposta() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Só leitura fictícia", "permissoes",
                Set.of("AGENTE_USAR", "ALUNO_LER", "TREINO_LER")), 200).path("id").asString();
        JsonNode membro = membroCom(perfil);
        Cena c = cena(membro);
        assertThat(proporNota(membro, c).isNull()).isTrue();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).doesNotContain("\"name\":\"alterar_cabecalho_sessao\"");

        Cena geral = new Cena(c.aluno(), c.plano(), c.treino(), conversa(admin, null));
        assertThat(proporNota(admin, geral).isNull()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from agente_proposta_de_plano where plano_id = ?::uuid", Integer.class,
                c.plano())).isZero();
    }

    // ---- o que o modelo não consegue ----

    @Test
    void planoDeOutroAlunoESegundoPlanoNaMesmaMensagemFicamDeFora() throws Exception {
        Cena c = cena(admin);
        Cena outra = cena(admin);
        // plano de outro aluno na conversa deste
        JsonNode alheio = comFerramenta(admin, c.conversa(), "alterar_cabecalho_sessao",
                entrada("planoId", outra.plano(), "sessaoUid", outra.treino().sessaoUid(), "observacao", NOTA));
        assertThat(alheio.path("proposta").isNull()).isTrue();

        String dieta = dieta(c.aluno());
        consentir(c.aluno());
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramentas(
                        new String[] {"a", "alterar_cabecalho_sessao",
                                entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA)},
                        new String[] {"b", "definir_agua_dieta", entrada("planoId", dieta, "litros", 3)}),
                ProvedorDoAgenteDeTeste.texto("Pronto."));
        JsonNode r = api.post("/agente/conversas/" + c.conversa() + "/mensagens", admin, Map.of("texto", "Os dois"), 200);
        assertThat(r.at("/proposta/tipo").asString()).isEqualTo("TREINO");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("um plano por mensagem");
    }

    @Test
    void conversaQueLeuExamePropoeNaMesmaMensagemENaSeguinte() throws Exception {
        Cena c = cena(admin);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("e", "ver_exames_aluno", "{}"),
                ProvedorDoAgenteDeTeste.ferramenta("p", "alterar_cabecalho_sessao",
                        entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA)),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        // o aviso de privacidade aceito, para o exame ser lido
        consentir(c.aluno());

        JsonNode mesma = api.post("/agente/conversas/" + c.conversa() + "/mensagens", admin, Map.of("texto", "Veja o exame e ajuste"), 200);
        assertThat(mesma.at("/proposta/tipo").asString()).isEqualTo("TREINO");
        assertThat(proporNota(admin, c).path("tipo").asString()).isEqualTo("TREINO");
    }

    // ---- dieta ----

    /** Dieta com um item manual, uma orientação e um ergogênico fictício no rascunho. */
    private String dieta(UUID aluno) throws Exception {
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", admin, Map.of("titulo", "Dieta fictícia"), 200);
        String id = plano.at("/plano/id").asString();
        Map<String, Object> item = Map.of("uid", UUID.randomUUID(), "nome", "Item fictício", "quantidade", 100, "unidade", "g",
                "kcal", 120, "manual", true);
        Map<String, Object> conteudo = Map.of("refeicoes", List.of(Map.of("uid", UUID.randomUUID(), "nome", "Almoço", "opcoes",
                        List.of(Map.of("uid", UUID.randomUUID(), "rotulo", "A", "itens", List.of(item))))),
                "orientacoes", List.of(Map.of("titulo", "Rotina", "texto", "Texto fictício de antes")),
                "ergogenicos", List.of(Map.of("uid", UUID.randomUUID(), "nome", "Item reservado fictício")));
        api.put("/planos-dieta/" + id + "/rascunho", admin,
                ApiDeTeste.rascunho("Dieta fictícia", conteudo, plano.at("/plano/versao").asLong()), 200);
        return id;
    }

    @Test
    void dietaMostraOTextoInteiroEPreservaOQueAPreviaNaoMostra() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Dieta");
        String dieta = dieta(aluno);
        consentir(aluno);
        String conversa = conversa(admin, aluno);
        JsonNode antes = plano("planos-dieta", dieta);
        String texto = "Orientação fictícia longa. " + "Beber água ao longo do dia. ".repeat(20);

        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramentas(
                        new String[] {"a", "definir_agua_dieta", entrada("planoId", dieta, "litros", 3)},
                        new String[] {"b", "definir_orientacao_dieta", entrada("planoId", dieta, "titulo", "Rotina", "texto", texto)},
                        new String[] {"c", "remover_item_refeicao",
                                entrada("planoId", dieta, "itemUid", antes.at("/rascunho/refeicoes/0/opcoes/0/itens/0/uid").asString())}),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        JsonNode p = api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Ajuste"), 200).path("proposta");

        assertThat(p.path("tipo").asString()).isEqualTo("DIETA");
        assertThat(p.path("diferencas")).hasSize(3);
        assertThat(p.toString()).contains(texto.strip(), "Texto fictício de antes", "3 L", "Item fictício")
                .doesNotContain("Item reservado");
        assertThat(jdbc.queryForObject("select conteudo_depois::text || diferencas::text from agente_proposta_de_plano"
                + " where id = ?::uuid", String.class, p.path("id").asString())).doesNotContain("Item reservado");

        api.post(confirmar(p), admin, null, 200);

        JsonNode depois = plano("planos-dieta", dieta).path("rascunho");
        assertThat(depois.path("aguaLitros").asInt()).isEqualTo(3);
        assertThat(depois.at("/refeicoes/0/opcoes/0/itens")).isEmpty();
        assertThat(depois.at("/orientacoes/0/texto").asString()).isEqualTo(texto.strip());
        assertThat(depois.path("ergogenicos")).isEqualTo(antes.at("/rascunho/ergogenicos"));
    }

    @Test
    void exercicioEmGrupoNaoERemovidoPelaProposta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Grupo");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        ObjectNode conteudo = json.valueToTree(treino.conteudo());
        ObjectNode sessao = (ObjectNode) conteudo.at("/sessoes/0");
        ObjectNode primeiro = (ObjectNode) sessao.at("/exercicios/0");
        ObjectNode segundo = primeiro.deepCopy();
        segundo.put("uid", UUID.randomUUID().toString());
        ObjectNode serie = (ObjectNode) segundo.at("/series/1").deepCopy();
        serie.put("uid", UUID.randomUUID().toString());
        segundo.putArray("series").add(serie);
        UUID grupo = UUID.randomUUID();
        primeiro.put("grupoUid", grupo.toString());
        segundo.put("grupoUid", grupo.toString());
        ((ArrayNode) sessao.path("exercicios")).add(segundo);
        sessao.putArray("grupos").addObject().put("uid", grupo.toString()).put("tecnica", "SUPERSET");
        String plano = api.publicarTreino(admin, aluno, json.treeToValue(conteudo, ConteudoTreino.class)).at("/plano/id").asString();

        JsonNode resposta = comFerramenta(admin, conversa(admin, aluno), "remover_exercicio_treino",
                entrada("planoId", plano, "exercicioUid", treino.exercicioUid()));

        assertThat(resposta.path("proposta").isNull()).isTrue();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("ajuste o grupo no editor");
    }

    @Test
    void falhaAoGravarAPropostaRespondeComTextoFixo() throws Exception {
        Cena c = cena(admin);
        doThrow(new IllegalStateException("falha fictícia")).when(propostas).criar(any(), any(), any(), any(), any());

        JsonNode resposta = comFerramenta(admin, c.conversa(), "alterar_cabecalho_sessao",
                entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA));

        assertThat(resposta.path("proposta").isNull()).isTrue();
        assertThat(resposta.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_SEM_PROPOSTA);
        assertThat(api.get("/agente/conversas/" + c.conversa(), admin, 200).at("/mensagens/1/texto").asString())
                .isEqualTo(AgenteService.TEXTO_SEM_PROPOSTA);
    }

    @Test
    void anonimizarOAlunoApagaAProposta() throws Exception {
        Cena c = cena(admin);
        proporNota(admin, c);

        api.patch("/alunos/" + c.aluno() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + c.aluno() + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Fictício Proposta"), 200);

        assertThat(jdbc.queryForObject("select count(*) from agente_proposta_de_plano where aluno_id = ?", Integer.class, c.aluno()))
                .isZero();
    }
}
