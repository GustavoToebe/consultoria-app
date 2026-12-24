package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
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
 * O assistente deixou de gravar (reforma de segurança): pedir qualquer ferramenta removida não muda o banco, e o que ele fez antes
 * continua valendo para a pessoa (Desfazer e rótulo na auditoria ao publicar). Conversas só da própria pessoa. Provedor simulado;
 * dados fictícios.
 *
 * <p>Os testes de publicar pelo cartão, anotar, etiquetar, repetir pasta, aplicar modelo, editar dieta e do teto de alunos por
 * mensagem saíram: as ferramentas não existem mais, e {@code nenhumaFerramentaRemovidaGravaNada} cobre todas.</p>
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

    /** Aluno com treino publicado e o rascunho alterado depois (há o que publicar). */
    private String[] treinoAPublicar(JsonNode login, String nome) throws Exception {
        UUID aluno = api.criarAluno(login, nome);
        String plano = api.publicarTreino(login, aluno, ApiDeTeste.treino().conteudo()).path("plano").path("id").asString();
        alterarRascunho(login, plano);
        return new String[] {aluno.toString(), plano};
    }

    private void alterarRascunho(JsonNode login, String plano) throws Exception {
        JsonNode d = api.get("/planos-treino/" + plano, login, 200);
        api.put("/planos-treino/" + plano + "/rascunho", login,
                ApiDeTeste.rascunho("Plano de teste", d.path("rascunho"), d.path("plano").path("versao").asLong()), 200);
    }

    private JsonNode publicarComCabecalho(JsonNode login, String plano, String mensagemId) throws Exception {
        long versao = api.get("/planos-treino/" + plano, login, 200).path("plano").path("versao").asLong();
        var r = mvc.perform(MockMvcRequestBuilders.post("/planos-treino/" + plano + "/publicar")
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header(OrigemDoChat.CABECALHO, mensagemId).contentType("application/json")
                .content(json.writeValueAsString(Map.of("versao", versao, "confirmarAvisos", true)))).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        return api.ler(r);
    }

    private JsonNode eventos(JsonNode login, String acao) throws Exception {
        return api.get("/auditoria?acao=" + acao, login, 200).path("itens");
    }

    private static final List<String> REMOVIDAS = List.of("propor_acao_cobranca", "propor_exclusao_plano", "propor_acesso_aluno",
            "preparar_publicacao", "repetir_pasta_no_proximo_ciclo", "aplicar_modelo_ao_aluno", "acrescentar_observacao_aluno",
            "alterar_tags_aluno", "salvar_preferencia_consultoria", "substituir_exercicio_treino", "adicionar_exercicio_treino",
            "remover_exercicio_treino", "ajustar_series_exercicio", "alterar_cabecalho_sessao", "substituir_item_refeicao",
            "ajustar_quantidade_item_dieta", "adicionar_item_refeicao", "remover_item_refeicao", "definir_agua_dieta",
            "definir_orientacao_dieta");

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
            // o formato que o app instalado espera continua
            for (String campo : List.of("acoes", "publicacoes", "alteracoes")) assertThat(r.path(campo).isArray()).as(campo).isTrue();
            assertThat(r.path("acoes")).isEmpty();
            assertThat(r.path("publicacoes")).isEmpty();
            assertThat(r.path("alteracoes")).isEmpty();
            assertThat(r.has("preferenciaSalva")).isTrue();
            assertThat(r.path("preferenciaSalva").isNull()).isTrue();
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
    void publicarOQueOAssistenteAlterouAntesAindaLevaORotulo() throws Exception {
        String[] p = treinoAPublicar(admin, "Aluno Fictício Publicação");
        String conversa = novaConversa(admin);
        String mensagem = enviar(admin, conversa, "Pedido fictício").path("mensagemId").asString();
        alteracaoAntiga(mensagem, "TREINO", p[0], p[1], "Plano de teste", "{}", 0);

        publicarComCabecalho(admin, p[1], mensagem);

        JsonNode publicacoes = eventos(admin, "TREINO_PUBLICADO");
        String pessoa = publicacoes.get(1).path("nomeUsuario").asString();
        assertThat(publicacoes.get(1).path("aPedidoDe").isNull()).isTrue();
        assertThat(publicacoes.get(0).path("nomeUsuario").asString()).isEqualTo("Over");
        assertThat(publicacoes.get(0).path("aPedidoDe").asString()).isEqualTo(pessoa);
        assertThat(publicacoes.get(0).path("origem").asString()).isEqualTo("Over, a pedido de " + pessoa);
        assertThat(publicacoes.get(0).path("usuarioId").asString()).isEqualTo(admin.path("usuario").path("id").asString());
        // A busca acha pelo nome do assistente.
        assertThat(api.get("/auditoria?acao=TREINO_PUBLICADO&busca=over", admin, 200).path("total").asInt()).isEqualTo(1);
    }

    @Test
    void cabecalhoDeOutraPessoaOutroPlanoOuOutraConsultoriaEhIgnorado() throws Exception {
        String[] p = treinoAPublicar(admin, "Aluno Fictício Cabeçalho");
        String[] outroPlano = treinoAPublicar(admin, "Aluna Fictícia Sem Proposta");
        String conversa = novaConversa(admin);
        String mensagem = enviar(admin, conversa, "Pedido fictício").path("mensagemId").asString();
        alteracaoAntiga(mensagem, "TREINO", p[0], p[1], "Plano de teste", "{}", 0);
        JsonNode outroAdmin = membro(jdbc.queryForObject("select id::text from perfil where nome = 'Administrador' and consultoria_id ="
                + " (select consultoria_id from usuario where id = ?::uuid)", String.class, admin.path("usuario").path("id").asString()));

        publicarComCabecalho(outroAdmin, p[1], mensagem);
        publicarComCabecalho(admin, outroPlano[1], mensagem);
        publicarComCabecalho(admin, outroPlano[1], "não é um id");
        JsonNode adminB = api.novoTreinador();
        String[] deB = treinoAPublicar(adminB, "Aluno Fictício de B");
        publicarComCabecalho(adminB, deB[1], mensagem);

        for (JsonNode login : List.of(admin, adminB)) {
            eventos(login, "TREINO_PUBLICADO").forEach(e -> assertThat(e.path("aPedidoDe").isNull()).isTrue());
        }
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

    @Test
    void publicarAPastaDeUmaAlteracaoAntigaTambemLevaORotulo() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Pasta");
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Ciclo fictício", "inicio", "2026-10-01", "fim", "2026-10-30"), 200).path("id").asString();
        String plano = api.post("/alunos/" + aluno + "/planos-treino", admin,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200).path("plano").path("id").asString();
        long versao = api.put("/planos-treino/" + plano + "/rascunho", admin, ApiDeTeste.rascunho("Treino fictício",
                ApiDeTeste.treino().conteudo(), api.get("/planos-treino/" + plano, admin, 200).path("plano").path("versao").asLong()), 200)
                .path("plano").path("versao").asLong();
        String mensagem = enviar(admin, novaConversa(admin), "Pedido fictício").path("mensagemId").asString();
        alteracaoAntiga(mensagem, "TREINO", aluno.toString(), plano, "Treino fictício", "{}", versao);

        var resposta = mvc.perform(MockMvcRequestBuilders.post("/pastas/" + pasta + "/publicar")
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                .header(OrigemDoChat.CABECALHO, mensagem).contentType("application/json")
                .content(json.writeValueAsString(Map.of("confirmarAvisos", true, "versoes", Map.of(plano, versao))))).andReturn();

        assertThat(resposta.getResponse().getStatus()).isEqualTo(200);
        assertThat(eventos(admin, "TREINO_PUBLICADO").get(0).path("nomeUsuario").asString()).isEqualTo("Over");
    }
}
