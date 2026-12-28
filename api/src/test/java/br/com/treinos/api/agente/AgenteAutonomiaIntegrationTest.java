package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O assistente não grava (reforma de segurança; o que sobrou de treino e dieta só propõe, ver {@code AgentePropostaIntegrationTest}):
 * pedir qualquer ferramenta removida não muda o banco, e o Desfazer segue valendo. Conversas só da própria pessoa. Provedor
 * simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAutonomiaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private String novaConversa(JsonNode login) throws Exception {
        return api.post("/agente/conversas", login, Map.of(), 200).path("id").asString();
    }

    private JsonNode enviar(JsonNode login, String conversa, String texto) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), 200);
    }

    private JsonNode membro(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode membroCom(String... permissoes) throws Exception {
        return membro(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes)), 200)
                .path("id").asString());
    }

    private String entrada(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return json.writeValueAsString(m);
    }

    /** Uma mensagem em que o modelo pede a ferramenta e depois responde. */
    private JsonNode comFerramenta(JsonNode login, String conversa, String nome, String entradaJson) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), nome, entradaJson),
                ProvedorDoAgenteDeTeste.texto("Feito."));
        return enviar(login, conversa, "Pedido fictício");
    }

    private String ultimoResultado() {
        return ProvedorDoAgenteDeTeste.ENVIADOS.get(ProvedorDoAgenteDeTeste.ENVIADOS.size() - 1);
    }

    private JsonNode eventos(JsonNode login, String acao) throws Exception {
        return api.get("/auditoria?acao=" + acao, login, 200).path("itens");
    }

    private static final List<String> REMOVIDAS = List.of("propor_acao_cobranca", "propor_exclusao_plano", "propor_acesso_aluno",
            "preparar_publicacao", "repetir_pasta_no_proximo_ciclo", "aplicar_modelo_ao_aluno", "acrescentar_observacao_aluno",
            "alterar_tags_aluno", "salvar_preferencia_consultoria");

    /** Impressão digital de cada tabela, menos as do chat e a do limite de uso (mudam em toda pergunta). */
    private Map<String, String> banco() {
        Map<String, String> r = new TreeMap<>();
        for (String t : jdbc.queryForList("select table_name from information_schema.tables where table_schema = current_schema()"
                + " and table_type = 'BASE TABLE' and table_name not in ('agente_conversa', 'agente_mensagem', 'agente_saldo', 'login_tentativa')"
                + " and has_table_privilege(format('%I.%I', table_schema, table_name), 'SELECT')", String.class)) {
            r.put(t, jdbc.queryForObject("select coalesce(md5(string_agg(linha_::text, '|' order by linha_::text)), '') from \""
                    + t + "\" linha_", String.class));
        }
        return r;
    }

    /** Uma alteração do assistente como as de antes: nenhuma ferramenta a cria mais, então vai direto ao banco. */
    private String alteracaoAntiga(String mensagemId, String tipo, String aluno, String plano, String tituloAntes,
                                   String rascunhoAntes, long versaoDepois) {
        return jdbc.queryForObject("insert into agente_alteracao (id, consultoria_id, mensagem_id, tipo, plano_id, aluno_id,"
                        + " titulo_antes, snapshot_antes, versao_depois, descricoes, campos) select gen_random_uuid(), consultoria_id, id,"
                        + " ?, ?::uuid, ?::uuid, ?, ?::jsonb, ?, '[\"Mudança fictícia\"]'::jsonb, '[\"titulo\"]'::jsonb"
                        + " from agente_mensagem where id = ?::uuid returning id::text",
                String.class, tipo, plano, aluno, tituloAntes, rascunhoAntes, versaoDepois, mensagemId);
    }

    // ---- o assistente não grava ----

    @Test
    void nenhumaFerramentaRemovidaGravaNada() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Intocado");
        api.convidarEEntrar(admin, aluno);
        String treino = api.publicarTreino(admin, aluno, ApiDeTeste.treino().conteudo()).path("plano").path("id").asString();
        String dieta = api.post("/alunos/" + aluno + "/planos-dieta", admin, Map.of("titulo", "Dieta fictícia"), 200)
                .path("plano").path("id").asString();
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Ciclo fictício", "inicio", "2026-10-01", "fim", "2026-10-30"), 200).path("id").asString();
        api.post("/receitas", admin, Map.of("tipo", "PLANO_TREINO", "nome", "Modelo Fictício",
                "conteudo", ApiDeTeste.treino().conteudo()), 200);
        api.post("/tags-de-alunos", admin, Map.of("nome", "Online", "cor", "#6B7280"), 200);
        String conversa = novaConversa(admin);
        enviar(admin, conversa, "Olá"); // o que a primeira mensagem cria já fica criado antes da comparação
        // um só pedido com os campos de todas: com a ferramenta registrada, o servidor tentaria executá-la
        String pedido = entrada("alunoId", aluno, "planoId", treino, "pastaId", pasta, "tipo", "TREINO", "acao", "DESATIVAR",
                "modelo", "Modelo Fictício", "texto", "Nota fictícia", "categoria", "ESTILO", "adicionar", List.of("Online"),
                "titulo", "Rotina", "litros", 3, "dietaId", dieta, "nome", "Outro nome");

        Map<String, String> antes = banco();
        assertThat(antes).containsKeys("aluno", "auditoria", "agente_alteracao", "agente_proposta");
        for (int i = 0; i < REMOVIDAS.size(); i += 8) {
            List<String> lote = REMOVIDAS.subList(i, Math.min(i + 8, REMOVIDAS.size()));
            String[][] chamadas = lote.stream().map(n -> new String[] {"t-" + n, n, pedido}).toArray(String[][]::new);
            ProvedorDoAgenteDeTeste.limpar();
            // responde pelo conteúdo, não pela ordem: a troca para o modelo de plano refaz a primeira chamada
            for (int vez = 0; vez < 3; vez++) {
                ProvedorDoAgenteDeTeste.ROTEIRO.add(p -> p.mensagens().toString().contains("tool_result")
                        ? ProvedorDoAgenteDeTeste.texto("Não gravo.") : ProvedorDoAgenteDeTeste.ferramentas(chamadas));
            }

            JsonNode r = enviar(admin, conversa, "Lembre, anote, apague, publique e desative o que pedi");

            assertThat(ultimoResultado().split("Esta ação não está disponível", -1)).as("%s", lote).hasSize(lote.size() + 1);
            assertThat(r.has("alteracoes")).isFalse();
            assertThat(r.has("proposta")).isTrue();
            assertThat(r.path("proposta").isNull()).isTrue();
            String oferecidas = ProvedorDoAgenteDeTeste.ENVIADOS.getFirst();
            assertThat(oferecidas).contains("\"name\":\"ler_plano_treino\"", "\"name\":\"calcular_equivalencia_alimento\"");
            for (String nome : REMOVIDAS) assertThat(oferecidas).doesNotContain("\"name\":\"" + nome + "\"");
        }
        assertThat(banco()).isEqualTo(antes);
    }

    // ---- o que ele fez antes continua valendo ----

    @Test
    void desfazerDeAlteracaoAntigaContinuaFuncionando() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Desfazer");
        String conversa = novaConversa(admin);
        for (String tipo : List.of("TREINO", "DIETA")) {
            String rota = tipo.equals("TREINO") ? "planos-treino" : "planos-dieta";
            String plano = api.post("/alunos/" + aluno + "/" + rota, admin, Map.of("titulo", "Plano de antes"), 200)
                    .path("plano").path("id").asString();
            JsonNode antes = api.get("/" + rota + "/" + plano, admin, 200);
            long versao = api.put("/" + rota + "/" + plano + "/rascunho", admin, ApiDeTeste.rascunho("Mudado pelo assistente",
                    antes.path("rascunho"), antes.path("plano").path("versao").asLong()), 200).path("plano").path("versao").asLong();
            String mensagem = enviar(admin, conversa, "Pedido fictício").path("mensagemId").asString();
            String alteracao = alteracaoAntiga(mensagem, tipo, aluno.toString(), plano, "Plano de antes",
                    json.writeValueAsString(antes.path("rascunho")), versao);

            assertThat(api.post("/agente/alteracoes/" + alteracao + "/desfazer", admin, null, 200).path("desfeita").asBoolean()).isTrue();

            assertThat(api.get("/" + rota + "/" + plano, admin, 200).path("plano").path("titulo").asString()).isEqualTo("Plano de antes");
            api.post("/agente/alteracoes/" + alteracao + "/desfazer", admin, null, 409);
        }
        assertThat(eventos(admin, "AGENTE_RASCUNHO_DESFEITO")).hasSize(2);
        assertThat(eventos(admin, "AGENTE_RASCUNHO_DESFEITO").get(0).path("aPedidoDe").isNull()).isFalse();
    }

    @Test
    void desfazerComOPlanoRemovidoDa409DeConflito() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Plano Removido");
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", admin, Map.of("titulo", "Plano de antes"), 200);
        String planoId = plano.path("plano").path("id").asString();
        String mensagem = enviar(admin, novaConversa(admin), "Pedido fictício").path("mensagemId").asString();
        String alteracao = alteracaoAntiga(mensagem, "TREINO", aluno.toString(), planoId, "Plano de antes",
                json.writeValueAsString(plano.path("rascunho")), plano.path("plano").path("versao").asLong());
        api.delete("/planos-treino/" + planoId, admin, 204);

        assertThat(api.post("/agente/alteracoes/" + alteracao + "/desfazer", admin, null, 409).path("codigo").asString())
                .isEqualTo("CONFLITO_EDICAO");
        assertThat(eventos(admin, "AGENTE_RASCUNHO_DESFEITO")).isEmpty();
    }

    // ---- conversas ----

    @Test
    void cadaPessoaListaEReabreSoAsSuasConversas() throws Exception {
        String conversa = novaConversa(admin);
        enviar(admin, conversa, "Qual o treino do aluno fictício?");
        novaConversa(admin); // sem mensagem: não entra na lista

        JsonNode lista = api.get("/agente/conversas", admin, 200);
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).path("id").asString()).isEqualTo(conversa);
        assertThat(lista.get(0).path("titulo").asString()).isEqualTo("Qual o treino do aluno fictício?");

        JsonNode colega = membroCom("ALUNO_LER", "AGENTE_USAR");
        assertThat(api.get("/agente/conversas", colega, 200)).isEmpty();
        api.get("/agente/conversas/" + conversa, colega, 404);
        JsonNode adminB = api.novoTreinador();
        assertThat(api.get("/agente/conversas", adminB, 200)).isEmpty();
        api.get("/agente/conversas/" + conversa, adminB, 404);
        api.get("/agente/conversas", membroCom("ALUNO_LER"), 403);
    }

    @Test
    void anonimizarApagaAConversaQueSoCitouOAlunoNumaFerramenta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Anonimizado");
        UUID outra = api.criarAluno(admin, "Zuleica Fictícia");
        String lida = api.post("/agente/conversas", admin, Map.of("alunoId", aluno), 200).path("id").asString();
        comFerramenta(admin, lida, "ler_contexto_aluno", entrada("alunoId", aluno));
        String buscada = novaConversa(admin);
        comFerramenta(admin, buscada, "buscar_alunos", entrada("busca", "Zuleica"));

        anonimizar(aluno, "Aluno Fictício Anonimizado");
        anonimizar(outra, "Zuleica Fictícia");

        api.get("/agente/conversas/" + lida, admin, 404);
        api.get("/agente/conversas/" + buscada, admin, 404);
    }

    private void anonimizar(UUID aluno, String nome) throws Exception {
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
    }

    /** A tabela da proposta antiga ainda existe (dropar não é aditivo): a anonimização segue apagando o que houver nela. */
    @Test
    void anonimizarApagaAConversaLigadaAoAlunoSoPelaTabelaAntiga() throws Exception {
        UUID aluno = api.criarAluno(admin, "Paula Fictícia");
        String conversa = novaConversa(admin);
        String mensagem = enviar(admin, conversa, "Pedido fictício").path("mensagemId").asString();
        jdbc.update("insert into agente_proposta (id, consultoria_id, mensagem_id, usuario_id, aluno_id, acao, alvo_id, versao_vista,"
                        + " situacao, expira_em) select gen_random_uuid(), consultoria_id, id, ?::uuid, ?, 'ACESSO_DESATIVAR', ?, 0,"
                        + " 'LIBERADA', now() + interval '10 minutes' from agente_mensagem where id = ?::uuid",
                admin.path("usuario").path("id").asString(), aluno, aluno, mensagem);

        anonimizar(aluno, "Paula Fictícia");

        api.get("/agente/conversas/" + conversa, admin, 404);
        assertThat(jdbc.queryForObject("select count(*) from agente_proposta where aluno_id = ?", Integer.class, aluno)).isZero();
    }
}
