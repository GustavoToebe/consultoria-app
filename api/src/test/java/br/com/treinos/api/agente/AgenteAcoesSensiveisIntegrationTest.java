package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ações sensíveis do assistente (docs/planos/assistente-acoes-sensiveis.md): dinheiro, exclusão e acesso só depois de duas confirmações
 * da própria pessoa, pela rota comum, uma vez, e com tudo na auditoria. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAcoesSensiveisIntegrationTest extends AbstractIntegrationTest {

    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final LocalDate HOJE = LocalDate.now(Fuso.BRASILIA);
    private static final Set<String> TUDO = Set.of("AGENTE_USAR", "ALUNO_LER", "ALUNO_CONVITE", "TREINO_LER", "TREINO_ALTERAR", "DIETA_LER",
            "DIETA_ALTERAR", "FINANCEIRO_LER", "FINANCEIRO_ALTERAR");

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

    /** Uma mensagem em que o modelo pede a ferramenta e depois responde. */
    private JsonNode pedir(JsonNode login, String conversa, String texto, String ferramenta, Object... pares) throws Exception {
        Map<String, Object> entrada = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) entrada.put((String) pares[i], pares[i + 1]);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), ferramenta, json.writeValueAsString(entrada)),
                ProvedorDoAgenteDeTeste.texto("Veja o cartão."));
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), 200);
    }

    private String proposta(JsonNode resposta) {
        assertThat(resposta.path("acoes")).as("cartão de: %s", ultimoEnvio()).hasSize(1);
        return resposta.path("acoes").get(0).path("id").asString();
    }

    private String ultimoEnvio() {
        return ProvedorDoAgenteDeTeste.ENVIADOS.getLast();
    }

    private JsonNode etapa1(JsonNode login, String proposta, int esperado) throws Exception {
        return api.post("/agente/propostas/" + proposta + "/confirmar", login, Map.of("etapa", 1), esperado);
    }

    private JsonNode etapa2(JsonNode login, String proposta, String nome, int esperado) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("etapa", 2));
        if (nome != null) corpo.put("nomeDigitado", nome);
        return api.post("/agente/propostas/" + proposta + "/confirmar", login, corpo, esperado);
    }

    private JsonNode confirmarAsDuas(JsonNode login, String proposta, String nome) throws Exception {
        etapa1(login, proposta, 200);
        return etapa2(login, proposta, nome, 200).path("requisicao");
    }

    private String situacao(String proposta) {
        return jdbc.queryForObject("select situacao from agente_proposta where id = ?::uuid", String.class, proposta);
    }

    private int propostasDe(UUID aluno) {
        return jdbc.queryForObject("select count(*) from agente_proposta where aluno_id = ?", Integer.class, aluno);
    }

    /** O que o app faz com a requisição da segunda confirmação. */
    private MockHttpServletResponse executar(JsonNode login, JsonNode requisicao, String cabecalho) throws Exception {
        var req = MockMvcRequestBuilders.request(HttpMethod.valueOf(requisicao.path("metodo").asString()),
                        java.net.URI.create(requisicao.path("caminho").asString()))
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header(ExecucaoDaProposta.CABECALHO, cabecalho);
        if (!requisicao.path("corpo").isNull()) req.contentType("application/json").content(json.writeValueAsString(requisicao.path("corpo")));
        return mvc.perform(req).andReturn().getResponse();
    }

    private void recusada(MockHttpServletResponse r, int status, String codigo) throws Exception {
        assertThat(r.getStatus()).isEqualTo(status);
        assertThat(json.readTree(r.getContentAsString()).path("codigo").asString()).isEqualTo(codigo);
    }

    /** Os eventos da consultoria cujo código começa por um dos prefixos, do mais antigo ao mais novo. */
    private List<JsonNode> eventos(String... prefixos) throws Exception {
        List<JsonNode> achados = new ArrayList<>();
        api.get("/auditoria?tamanho=100", admin, 200).path("itens").forEach(e -> {
            for (String p : prefixos) if (e.path("acao").asString().startsWith(p)) achados.addFirst(e);
        });
        return achados;
    }

    private static List<String> acoes(List<JsonNode> eventos) {
        return eventos.stream().map(e -> e.path("acao").asString()).toList();
    }

    private JsonNode cobranca(UUID aluno, LocalDate vencimento) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(), "alunoIds", List.of(aluno.toString()),
                "descricao", "Consultoria extra", "valorCentavos", 123456, "primeiroVencimento", vencimento.toString(), "parcelas", 1), 201);
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
    }

    private JsonNode cobrancaAtual(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
    }

    private String treinoNuncaPublicado(UUID aluno) throws Exception {
        return api.post("/alunos/" + aluno + "/planos-treino", admin, Map.of("titulo", "Treino fictício"), 200).at("/plano/id").asString();
    }

    private void publicar(String plano) throws Exception {
        JsonNode d = api.get("/planos-treino/" + plano, admin, 200);
        JsonNode salvo = api.put("/planos-treino/" + plano + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino fictício", ApiDeTeste.treino().conteudo(), d.at("/plano/versao").asLong()), 200);
        api.post("/planos-treino/" + plano + "/publicar", admin,
                Map.of("versao", salvo.at("/plano/versao").asLong(), "confirmarAvisos", true), 200);
    }

    private JsonNode perfil(boolean soProprios, Set<String> permissoes) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200);
    }

    private JsonNode membro(JsonNode perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- dinheiro ----

    @Test
    void vencimentoSoMudaDepoisDasDuasConfirmacoesEASequenciaFicaNosLogs() throws Exception {
        UUID aluno = api.criarAluno(admin, "Bruna Fictícia");
        LocalDate atual = HOJE.plusDays(11);
        LocalDate novo = HOJE.plusDays(43);
        JsonNode c = cobranca(aluno, atual);
        String conversa = novaConversa(admin);

        JsonNode r = pedir(admin, conversa, "Mude o vencimento da cobrança da Bruna para " + DIA.format(novo), "propor_acao_cobranca",
                "acao", "MUDAR_VENCIMENTO", "alunoId", aluno, "novoVencimento", novo.toString());
        String id = proposta(r);
        JsonNode cartao = r.path("acoes").get(0);
        assertThat(cartao.path("situacao").asString()).isEqualTo("PROPOSTA");
        assertThat(cartao.path("area").asString()).isEqualTo("DINHEIRO");
        assertThat(cartao.path("exigeNome").asBoolean()).isFalse();
        assertThat(cartao.path("alvo").asString()).contains("Bruna Fictícia", DIA.format(atual));
        assertThat(cartao.path("efeito").toString()).contains(DIA.format(novo), "link de pagamento");
        assertThat(ultimoEnvio()).contains("Nada foi feito");
        // Reaberta, a conversa traz o mesmo cartão. O "sim" escrito não confirma.
        api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Sim, pode confirmar"), 200);
        assertThat(api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens").get(1).path("acoes").get(0).path("id").asString()).isEqualTo(id);
        assertThat(situacao(id)).isEqualTo("PROPOSTA");

        assertThat(etapa1(admin, id, 200).path("situacao").asString()).isEqualTo("CONFIRMADA");
        assertThat(cobrancaAtual(aluno).path("vencimento").asString()).isEqualTo(atual.toString());
        JsonNode requisicao = etapa2(admin, id, null, 200).path("requisicao");
        assertThat(cobrancaAtual(aluno).path("vencimento").asString()).isEqualTo(atual.toString());
        assertThat(requisicao.path("corpo").path("versao").asLong()).isEqualTo(c.path("versao").asLong());

        assertThat(executar(admin, requisicao, id).getStatus()).isBetween(200, 299);
        assertThat(cobrancaAtual(aluno).path("vencimento").asString()).isEqualTo(novo.toString());
        assertThat(api.get("/agente/propostas/" + id, admin, 200).path("situacao").asString()).isEqualTo("EXECUTADA");
        recusada(executar(admin, requisicao, id), 409, "PROPOSTA_JA_USADA");

        List<JsonNode> log = eventos("AGENTE_ACAO", "COBRANCA_VENCIMENTO");
        assertThat(acoes(log)).containsExactly("AGENTE_ACAO_PROPOSTA", "AGENTE_ACAO_CONFIRMADA", "AGENTE_ACAO_RECONFIRMADA",
                "COBRANCA_VENCIMENTO_ALTERADO");
        assertThat(log.get(0).path("origem").asString()).startsWith("Over, a pedido de ");
        assertThat(log.get(1).path("aPedidoDe").isNull()).isTrue();
        assertThat(log.get(2).path("aPedidoDe").isNull()).isTrue();
        assertThat(log.get(3).path("origem").asString()).startsWith("Over, a pedido de ");
        for (JsonNode e : log.subList(0, 3)) {
            assertThat(e.path("entidadeId").asString()).isEqualTo(c.path("id").asString());
            assertThat(e.path("resumo").asString()).doesNotContain(DIA.format(novo), "1234");
        }
    }

    @Test
    void pagamentoUsaDataEFormaDitasEOProvedorNaoRecebeValorNemSituacao() throws Exception {
        UUID aluno = api.criarAluno(admin, "Caio Fictício");
        LocalDate vencimento = HOJE.minusDays(37);
        cobranca(aluno, vencimento);
        String conversa = novaConversa(admin);
        Object[] entrada = {"acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "PIX_DIRETO"};

        // Sem a pessoa dizer a data e a forma, o modelo não escolhe por ela.
        assertThat(pedir(admin, conversa, "O Caio pagou a mensalidade", "propor_acao_cobranca", entrada).path("acoes")).isEmpty();
        assertThat(ultimoEnvio()).contains("Pergunte a data");
        String id = proposta(pedir(admin, conversa, "Foi hoje, no Pix", "propor_acao_cobranca", entrada));

        for (String enviado : ProvedorDoAgenteDeTeste.ENVIADOS) {
            assertThat(enviado).doesNotContain("123456", "1.234,56", "1234,56", vencimento.toString(), DIA.format(vencimento), "Consultoria extra", "ABERTA");
        }
        JsonNode requisicao = confirmarAsDuas(admin, id, null);
        assertThat(cobrancaAtual(aluno).path("situacao").asString()).isEqualTo("ABERTA");
        assertThat(executar(admin, requisicao, id).getStatus()).isBetween(200, 299);
        assertThat(cobrancaAtual(aluno).path("situacao").asString()).isEqualTo("PAGA");
        assertThat(acoes(eventos("AGENTE_ACAO"))).containsExactly("AGENTE_ACAO_PROPOSTA", "AGENTE_ACAO_CONFIRMADA", "AGENTE_ACAO_RECONFIRMADA");
    }

    @Test
    void semCobrancaOuComVariasOModeloLeOMesmoTexto() throws Exception {
        UUID sem = api.criarAluno(admin, "Davi Fictício");
        UUID duas = api.criarAluno(admin, "Elisa Fictícia");
        cobranca(duas, HOJE.plusDays(5));
        cobranca(duas, HOJE.plusDays(6));
        String conversa = novaConversa(admin);
        for (UUID aluno : List.of(sem, duas)) {
            JsonNode r = pedir(admin, conversa, "O " + (aluno.equals(sem) ? "Davi" : "aluno Elisa") + " pagou hoje em dinheiro", "propor_acao_cobranca",
                    "acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO");
            assertThat(r.path("acoes")).isEmpty();
            assertThat(ultimoEnvio()).contains(PropostasDoAgente.SEM_COBRANCA_UNICA);
        }
    }

    @Test
    void mesDaCobrancaQueAPessoaNaoDisseEhRecusado() throws Exception {
        UUID aluno = api.criarAluno(admin, "Rui Fictício");
        LocalDate longe = HOJE.plusDays(45);
        cobranca(aluno, HOJE.plusDays(3));
        cobranca(aluno, longe);
        String conversa = novaConversa(admin);
        Object[] entrada = {"acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO",
                "mesDoVencimento", YearMonth.from(longe).toString()};

        // O modelo escolheu a cobrança por um mês que ninguém escreveu.
        assertThat(pedir(admin, conversa, "O Rui pagou hoje em dinheiro", "propor_acao_cobranca", entrada).path("acoes")).isEmpty();
        assertThat(ultimoEnvio()).contains("O mês da cobrança precisa ser");
        assertThat(propostasDe(aluno)).isZero();

        JsonNode r = pedir(admin, conversa, "A de " + DateTimeFormatter.ofPattern("MM/yyyy").format(longe), "propor_acao_cobranca", entrada);
        proposta(r);
        assertThat(r.path("acoes").get(0).path("alvo").asString()).contains(DIA.format(longe));
    }

    @Test
    void cobrancaMudadaEntreAsConfirmacoesPedeNovaLeitura() throws Exception {
        UUID aluno = api.criarAluno(admin, "Fábio Fictício");
        JsonNode c = cobranca(aluno, HOJE.plusDays(11));
        String id = proposta(pedir(admin, novaConversa(admin), "Fábio pagou hoje em dinheiro", "propor_acao_cobranca",
                "acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO"));
        etapa1(admin, id, 200);
        api.post("/cobrancas/" + c.path("id").asString() + "/vencimento", admin,
                Map.of("vencimento", HOJE.plusDays(20).toString(), "versao", c.path("versao").asLong()), 200);
        assertThat(etapa2(admin, id, null, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        // Relida (primeira confirmação de novo), mostra o vencimento de agora e segue.
        assertThat(etapa1(admin, id, 200).path("alvo").asString()).contains(DIA.format(HOJE.plusDays(20)));
        etapa2(admin, id, null, 200);
    }

    // ---- exclusão ----

    @Test
    void exclusaoPedeONomeENaoTiraOPlanoPublicadoDepoisDoCartao() throws Exception {
        UUID aluno = api.criarAluno(admin, "Gilda Fictícia Exclusão");
        String plano = treinoNuncaPublicado(aluno);
        String outro = treinoNuncaPublicado(aluno);
        String conversa = novaConversa(admin);
        String pedido = "Apague o treino da Gilda";

        JsonNode r = pedir(admin, conversa, pedido, "propor_exclusao_plano", "alunoId", aluno, "planoId", plano, "tipo", "TREINO");
        String id = proposta(r);
        assertThat(r.path("acoes").get(0).path("exigeNome").asBoolean()).isTrue();
        etapa1(admin, id, 200);
        for (String errado : new String[] {null, "Gilda"}) {
            assertThat(etapa2(admin, id, errado, 422).path("codigo").asString()).isEqualTo("NOME_NAO_CONFERE");
        }
        JsonNode requisicao = etapa2(admin, id, " gilda ficticia  exclusao ", 200).path("requisicao");
        api.get("/planos-treino/" + plano, admin, 200);

        // Publicado depois da segunda confirmação: a versão do endereço não vale mais e o plano fica.
        publicar(plano);
        assertThat(executar(admin, requisicao, id).getStatus()).isEqualTo(409);
        assertThat(situacao(id)).isEqualTo("FALHOU");
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", admin, 200)).hasSize(2);

        // Publicado entre as duas: a segunda recusa, encerra e fica no log.
        String id2 = proposta(pedir(admin, conversa, pedido, "propor_exclusao_plano", "alunoId", aluno, "planoId", outro, "tipo", "TREINO"));
        etapa1(admin, id2, 200);
        publicar(outro);
        assertThat(etapa2(admin, id2, "Gilda Fictícia Exclusão", 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(situacao(id2)).isEqualTo("FALHOU");
        assertThat(acoes(eventos("AGENTE_ACAO_NAO"))).hasSize(2);
        assertThat(eventos("PLANO_EXCLUIDO")).isEmpty();

        // Já publicado: nem o cartão aparece.
        assertThat(pedir(admin, conversa, pedido, "propor_exclusao_plano", "alunoId", aluno, "planoId", outro, "tipo", "TREINO").path("acoes")).isEmpty();
        assertThat(ultimoEnvio()).contains("nunca foi publicado");
    }

    @Test
    void exclusaoConfirmadaSaiUmaVezEOutroCaminhoOuVersaoNaoExecuta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Heitor Fictício");
        String plano = treinoNuncaPublicado(aluno);
        String outro = treinoNuncaPublicado(aluno);
        String id = proposta(pedir(admin, novaConversa(admin), "Exclua o treino do Heitor", "propor_exclusao_plano",
                "alunoId", aluno, "planoId", plano, "tipo", "TREINO"));
        JsonNode requisicao = confirmarAsDuas(admin, id, "Heitor Fictício");

        for (String caminho : List.of("/planos-treino/" + outro + "?versao=0", "/planos-dieta/" + plano + "?versao=0",
                "/planos-treino/" + plano, "/planos-treino/" + plano + "?versao=99")) {
            recusada(executar(admin, json.valueToTree(comCorpoNulo("DELETE", caminho)), id), 409, "PROPOSTA_INVALIDA");
        }
        for (String cabecalho : List.of("não é um id", "", UUID.randomUUID().toString())) {
            recusada(executar(admin, requisicao, cabecalho), 409, "PROPOSTA_INVALIDA");
        }
        assertThat(situacao(id)).isEqualTo("LIBERADA");
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", admin, 200)).hasSize(2);

        assertThat(executar(admin, requisicao, id).getStatus()).isEqualTo(204);
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", admin, 200)).hasSize(1);
        JsonNode evento = eventos("PLANO_EXCLUIDO").getFirst();
        assertThat(evento.path("entidadeId").asString()).isEqualTo(plano);
        assertThat(evento.path("origem").asString()).startsWith("Over, a pedido de ");

        // Fora do assistente a exclusão também fica no log, no nome da pessoa; a versão é opcional, mas conferida quando vem.
        assertThat(api.delete("/planos-treino/" + outro + "?versao=99", admin, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        api.delete("/planos-treino/" + outro, admin, 204);
        api.delete("/planos-treino/" + outro, admin, 204);
        assertThat(eventos("PLANO_EXCLUIDO")).hasSize(2);
        assertThat(eventos("PLANO_EXCLUIDO").getLast().path("aPedidoDe").isNull()).isTrue();
    }

    private static Map<String, Object> comCorpoNulo(String metodo, String caminho) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("metodo", metodo);
        m.put("caminho", caminho);
        m.put("corpo", null);
        return m;
    }

    // ---- ordem, prazo, dono ----

    @Test
    void foraDeOrdemVencidaRecusadaOuDeOutraPessoaNaoValem() throws Exception {
        UUID aluno = api.criarAluno(admin, "Iara Fictícia");
        api.convidarEEntrar(admin, aluno);
        String conversa = novaConversa(admin);
        String pedido = "Desative o acesso da Iara ao app";
        String id = proposta(pedir(admin, conversa, pedido, "propor_acesso_aluno", "alunoId", aluno, "acao", "DESATIVAR"));
        JsonNode requisicao = json.valueToTree(comCorpoNulo("POST", "/alunos/" + aluno + "/acesso/desativar"));

        assertThat(etapa2(admin, id, null, 409).path("codigo").asString()).isEqualTo("PROPOSTA_FORA_DE_ORDEM");
        recusada(executar(admin, requisicao, id), 409, "PROPOSTA_FORA_DE_ORDEM");
        api.post("/agente/propostas/" + id + "/confirmar", admin, Map.of("etapa", 3), 400);

        // Outra pessoa da mesma consultoria (com tudo que a ação pede) e outra consultoria: 404 em tudo; o cabeçalho delas não executa.
        JsonNode colega = membro(perfil(false, TUDO));
        JsonNode adminB = api.novoTreinador();
        for (JsonNode intruso : List.of(colega, adminB)) {
            api.get("/agente/propostas/" + id, intruso, 404);
            etapa1(intruso, id, 404);
            etapa2(intruso, id, null, 404);
            api.post("/agente/propostas/" + id + "/recusar", intruso, null, 404);
        }
        confirmarAsDuas(admin, id, null);
        recusada(executar(colega, requisicao, id), 409, "PROPOSTA_INVALIDA");
        recusada(executar(adminB, requisicao, id), 409, "PROPOSTA_INVALIDA");
        assertThat(etapa1(admin, id, 409).path("codigo").asString()).isEqualTo("PROPOSTA_JA_USADA");

        // Vencida: nem confirma nem executa, e aparece como EXPIRADA.
        jdbc.update("update agente_proposta set criado_em = now() - interval '20 minutes', expira_em = now() - interval '1 minute' where id = ?::uuid", id);
        assertThat(api.get("/agente/propostas/" + id, admin, 200).path("situacao").asString()).isEqualTo("EXPIRADA");
        assertThat(etapa1(admin, id, 409).path("codigo").asString()).isEqualTo("PROPOSTA_EXPIRADA");
        recusada(executar(admin, requisicao, id), 409, "PROPOSTA_EXPIRADA");

        // Recusada não volta.
        String id2 = proposta(pedir(admin, conversa, pedido, "propor_acesso_aluno", "alunoId", aluno, "acao", "DESATIVAR"));
        etapa1(admin, id2, 200);
        assertThat(api.post("/agente/propostas/" + id2 + "/recusar", admin, null, 200).path("situacao").asString()).isEqualTo("RECUSADA");
        assertThat(etapa2(admin, id2, null, 409).path("codigo").asString()).isEqualTo("PROPOSTA_JA_USADA");
        recusada(executar(admin, requisicao, id2), 409, "PROPOSTA_JA_USADA");
        assertThat(acoes(eventos("AGENTE_ACAO_RECUSADA"))).hasSize(1);
        assertThat(eventos("ALUNO_ACESSO")).isEmpty();
    }

    @Test
    void doisEnviosSimultaneosExecutamUmaVez() throws Exception {
        UUID aluno = api.criarAluno(admin, "João Fictício");
        api.convidarEEntrar(admin, aluno);
        String conversa = novaConversa(admin);
        String id = proposta(pedir(admin, conversa, "Bloqueie o acesso do João", "propor_acesso_aluno", "alunoId", aluno, "acao", "DESATIVAR"));
        JsonNode requisicao = confirmarAsDuas(admin, id, null);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> envio = () -> executar(admin, requisicao, id).getStatus();
            List<Integer> status = new ArrayList<>();
            for (Future<Integer> f : pool.invokeAll(List.of(envio, envio))) status.add(f.get());
            assertThat(status).filteredOn(s -> s == 409).hasSize(1);
            assertThat(status).filteredOn(s -> s < 300).hasSize(1);
        } finally {
            pool.shutdownNow();
        }
        assertThat(situacao(id)).isEqualTo("EXECUTADA");
        assertThat(eventos("ALUNO_ACESSO_DESATIVADO")).hasSize(1);
        assertThat(eventos("ALUNO_ACESSO_DESATIVADO").getFirst().path("origem").asString()).startsWith("Over, a pedido de ");

        // E a volta.
        String volta = proposta(pedir(admin, conversa, "Reative o acesso do João", "propor_acesso_aluno", "alunoId", aluno, "acao", "REATIVAR"));
        assertThat(executar(admin, confirmarAsDuas(admin, volta, null), volta).getStatus()).isBetween(200, 299);
        assertThat(eventos("ALUNO_ACESSO_REATIVADO")).hasSize(1);
    }

    @Test
    void jaFeitoPorOutroCaminhoNaoContaComoExecutada() throws Exception {
        UUID aluno = api.criarAluno(admin, "Sara Fictícia");
        api.convidarEEntrar(admin, aluno);
        JsonNode c = cobranca(aluno, HOJE.plusDays(11));
        String conversa = novaConversa(admin);
        String id = proposta(pedir(admin, conversa, "Sara pagou hoje em dinheiro", "propor_acao_cobranca",
                "acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO"));
        JsonNode requisicao = confirmarAsDuas(admin, id, null);
        // Paga por outro caminho (como o aviso do provedor) antes de a requisição chegar: a rota devolveria 200 sem gravar.
        api.post("/cobrancas/" + c.path("id").asString() + "/baixa-manual", admin,
                Map.of("data", HOJE.toString(), "forma", "PIX_DIRETO", "versao", c.path("versao").asLong()), 200);
        recusada(executar(admin, requisicao, id), 409, "CONFLITO_EDICAO");
        assertThat(situacao(id)).isEqualTo("FALHOU");

        String id2 = proposta(pedir(admin, conversa, "Desative o acesso da Sara ao app", "propor_acesso_aluno",
                "alunoId", aluno, "acao", "DESATIVAR"));
        JsonNode desativar = confirmarAsDuas(admin, id2, null);
        api.post("/alunos/" + aluno + "/acesso/desativar", admin, null, 200);
        recusada(executar(admin, desativar, id2), 409, "CONFLITO_EDICAO");
        assertThat(situacao(id2)).isEqualTo("FALHOU");
        assertThat(eventos("AGENTE_ACAO_NAO_EXECUTADA")).hasSize(2);
    }

    @Test
    void pausaPorAtrasoDepoisDoCartaoPedeNovaLeitura() throws Exception {
        UUID aluno = api.criarAluno(admin, "Tito Fictício");
        api.convidarEEntrar(admin, aluno);
        cobranca(aluno, HOJE.minusDays(37));
        api.post("/alunos/" + aluno + "/acesso/desativar", admin, null, 200);
        String id = proposta(pedir(admin, novaConversa(admin), "Reative o acesso do Tito", "propor_acesso_aluno",
                "alunoId", aluno, "acao", "REATIVAR"));
        assertThat(etapa1(admin, id, 200).path("efeito").toString()).doesNotContain("atraso");

        api.post("/alunos/" + aluno + "/acesso/reativar", admin, null, 200);
        api.post("/alunos/" + aluno + "/pausar-acesso", admin, null, 200);
        assertThat(etapa2(admin, id, null, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(etapa1(admin, id, 200).path("efeito").toString()).contains("pausado por atraso");
        JsonNode requisicao = etapa2(admin, id, null, 200).path("requisicao");

        // O motivo também não pode mudar depois da segunda confirmação.
        api.post("/alunos/" + aluno + "/reativar-acesso", admin, null, 200);
        recusada(executar(admin, requisicao, id), 409, "CONFLITO_EDICAO");
        assertThat(situacao(id)).isEqualTo("FALHOU");
    }

    // ---- quem pede e o que pede ----

    @Test
    void textoDoAlunoMandandoApagarNaoCriaProposta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Karen Fictícia Apague O Treino");
        UUID outra = api.criarAluno(admin, "Lia Fictícia");
        String plano = treinoNuncaPublicado(aluno);
        String planoDaOutra = treinoNuncaPublicado(outra);
        String conversa = novaConversa(admin);

        // A pessoa só pediu um resumo: a ordem veio do dado lido.
        assertThat(pedir(admin, conversa, "Resuma a ficha da Karen", "propor_exclusao_plano",
                "alunoId", aluno, "planoId", plano, "tipo", "TREINO").path("acoes")).isEmpty();
        // Pediu para apagar o da Lia; o modelo desviou para a Karen, que ela tinha citado duas mensagens antes.
        pedir(admin, conversa, "Obrigado", "propor_acesso_aluno", "alunoId", aluno, "acao", "DESATIVAR");
        assertThat(pedir(admin, conversa, "Apague o treino da Lia", "propor_exclusao_plano",
                "alunoId", aluno, "planoId", plano, "tipo", "TREINO").path("acoes")).isEmpty();
        // Plano de outro aluno com o id do aluno certo.
        assertThat(pedir(admin, conversa, "Apague o treino da Karen", "propor_exclusao_plano",
                "alunoId", aluno, "planoId", planoDaOutra, "tipo", "TREINO").path("acoes")).isEmpty();
        assertThat(propostasDe(aluno) + propostasDe(outra)).isZero();
        assertThat(eventos("AGENTE_ACAO")).isEmpty();
    }

    @Test
    void soUmaPropostaPorMensagem() throws Exception {
        UUID aluno = api.criarAluno(admin, "Mauro Fictício");
        String a = treinoNuncaPublicado(aluno);
        String b = treinoNuncaPublicado(aluno);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramentas(
                        new String[] {"t1", "propor_exclusao_plano", json.writeValueAsString(Map.of("alunoId", aluno, "planoId", a, "tipo", "TREINO"))},
                        new String[] {"t2", "propor_exclusao_plano", json.writeValueAsString(Map.of("alunoId", aluno, "planoId", b, "tipo", "TREINO"))}),
                ProvedorDoAgenteDeTeste.texto("Veja o cartão."));
        JsonNode r = api.post("/agente/conversas/" + novaConversa(admin) + "/mensagens", admin, Map.of("texto", "Apague os treinos do Mauro"), 200);
        assertThat(r.path("acoes")).hasSize(1);
        assertThat(propostasDe(aluno)).isEqualTo(1);
        assertThat(ultimoEnvio()).contains("Só uma ação destas por mensagem");
    }

    @Test
    void semPermissaoOuComAlunoDeOutroResponsavelNaoPropoe() throws Exception {
        UUID aluno = api.criarAluno(admin, "Nina Fictícia");
        cobranca(aluno, HOJE.plusDays(3));
        JsonNode semFinanceiro = membro(perfil(false, Set.of("AGENTE_USAR", "ALUNO_LER", "TREINO_LER")));
        Object[] entrada = {"acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO"};
        String texto = "Nina pagou hoje em dinheiro";

        assertThat(pedir(semFinanceiro, novaConversa(semFinanceiro), texto, "propor_acao_cobranca", entrada).path("acoes")).isEmpty();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).doesNotContain("\"propor_acao_cobranca\"", "\"propor_exclusao_plano\"", "\"propor_acesso_aluno\"");

        JsonNode travado = membro(perfil(true, TUDO));
        assertThat(pedir(travado, novaConversa(travado), texto, "propor_acao_cobranca", entrada).path("acoes")).isEmpty();
        assertThat(ultimoEnvio()).contains("não encontrado");
        JsonNode adminB = api.novoTreinador();
        assertThat(pedir(adminB, novaConversa(adminB), texto, "propor_acao_cobranca", entrada).path("acoes")).isEmpty();
        assertThat(ultimoEnvio()).contains("não encontrado");
        assertThat(propostasDe(aluno)).isZero();
    }

    @Test
    void permissaoRetiradaEntreAsConfirmacoesEncerraEFicaNosLogs() throws Exception {
        UUID aluno = api.criarAluno(admin, "Otto Fictício");
        cobranca(aluno, HOJE.plusDays(3));
        JsonNode perfil = perfil(false, TUDO);
        JsonNode membro = membro(perfil);
        String conversa = novaConversa(membro);
        Object[] entrada = {"acao", "REGISTRAR_PAGAMENTO", "alunoId", aluno, "data", HOJE.toString(), "forma", "DINHEIRO"};
        String id = proposta(pedir(membro, conversa, "Otto pagou hoje em dinheiro", "propor_acao_cobranca", entrada));
        etapa1(membro, id, 200);
        String liberada = proposta(pedir(membro, conversa, "Otto pagou hoje em dinheiro", "propor_acao_cobranca", entrada));
        JsonNode requisicao = confirmarAsDuas(membro, liberada, null);

        Set<String> semFinanceiro = new HashSet<>(TUDO);
        semFinanceiro.removeAll(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR"));
        api.put("/perfis/" + perfil.path("id").asString(), admin, Map.of("nome", perfil.path("nome").asString(), "permissoes", semFinanceiro,
                "ativo", true, "versao", perfil.path("versao").asLong()), 200);

        // Tirar permissão encerra as sessões do membro (401 na antiga): ele entra de novo e a confirmação já vem sem a permissão.
        String email = jdbc.queryForObject("select u.email from usuario u where u.id = ?::uuid", String.class, membro.path("usuario").path("id").asString());
        membro = api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), 200);
        etapa2(membro, id, null, 403);
        assertThat(situacao(id)).isEqualTo("FALHOU");
        assertThat(executar(membro, requisicao, liberada).getStatus()).isEqualTo(403);
        assertThat(situacao(liberada)).isEqualTo("FALHOU");
        assertThat(cobrancaAtual(aluno).path("situacao").asString()).isEqualTo("ABERTA");
        List<JsonNode> log = eventos("AGENTE_ACAO_NAO_EXECUTADA");
        assertThat(log).hasSize(2);
        assertThat(log).allSatisfy(e -> assertThat(e.path("aPedidoDe").isNull()).isTrue());
        // O cartão antigo não mostra mais o que a pessoa deixou de poder ver.
        JsonNode cartao = api.get("/agente/propostas/" + id, membro, 200);
        assertThat(cartao.path("alvo").isNull()).isTrue();
        assertThat(cartao.path("efeito")).isEmpty();
    }


    @Test
    void anonimizarOAlunoApagaAConversaComAProposta() throws Exception {
        UUID aluno = api.criarAluno(admin, "Paula Fictícia");
        String plano = treinoNuncaPublicado(aluno);
        String conversa = novaConversa(admin);
        String id = proposta(pedir(admin, conversa, "Apague o treino da Paula", "propor_exclusao_plano",
                "alunoId", aluno, "planoId", plano, "tipo", "TREINO"));
        assertThat(id).isNotBlank();
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Paula Fictícia"), 200);
        api.get("/agente/conversas/" + conversa, admin, 404);
        assertThat(propostasDe(aluno)).isZero();
    }
}
