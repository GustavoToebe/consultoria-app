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
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ações sensíveis do assistente saíram (reforma de segurança): antes, duas confirmações executavam cobrança, exclusão e acesso;
 * agora o cartão que sobrou não confirma nem executa, nem liberado e dentro do prazo, e a tela segue fazendo tudo. Propor deixou
 * de existir (ver {@link AgenteAutonomiaIntegrationTest#nenhumaFerramentaRemovidaGravaNada}). Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAcoesSensiveisIntegrationTest extends AbstractIntegrationTest {

    private static final LocalDate HOJE = LocalDate.now(Fuso.BRASILIA);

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

    private String novaConversa() throws Exception {
        return api.post("/agente/conversas", admin, Map.of(), 200).path("id").asString();
    }

    /** Um cartão de antes da mudança, já liberado pelas duas confirmações: nada mais o cria, então vai direto ao banco. */
    private String cartaoAntigo(String conversa, UUID aluno, String acao, String alvo, long versao, LocalDate data, String forma)
            throws Exception {
        String mensagem = api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Pedido fictício"), 200)
                .path("mensagemId").asString();
        return jdbc.queryForObject("insert into agente_proposta (id, consultoria_id, mensagem_id, usuario_id, aluno_id, acao, alvo_id,"
                        + " versao_vista, data, forma, situacao, expira_em) select gen_random_uuid(), consultoria_id, id, ?::uuid, ?, ?,"
                        + " ?::uuid, ?, ?::date, ?, 'LIBERADA', now() + interval '10 minutes' from agente_mensagem where id = ?::uuid"
                        + " returning id::text",
                String.class, admin.path("usuario").path("id").asString(), aluno, acao, alvo, versao,
                data == null ? null : data.toString(), forma, mensagem);
    }

    private MockHttpServletResponse executar(JsonNode login, String metodo, String caminho, Map<String, ?> corpo, String cabecalho)
            throws Exception {
        var req = MockMvcRequestBuilders.request(HttpMethod.valueOf(metodo), java.net.URI.create(caminho))
                .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header(ExecucaoDaProposta.CABECALHO, cabecalho);
        if (corpo != null) req.contentType("application/json").content(json.writeValueAsString(corpo));
        return mvc.perform(req).andReturn().getResponse();
    }

    private void recusada(MockHttpServletResponse r) throws Exception {
        assertThat(r.getStatus()).isEqualTo(409);
        assertThat(json.readTree(r.getContentAsString()).path("codigo").asString()).isEqualTo("PROPOSTA_EXPIRADA");
    }

    private JsonNode cobranca(UUID aluno) throws Exception {
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
    }

    private JsonNode cobrar(UUID aluno) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(), "alunoIds", List.of(aluno.toString()),
                "descricao", "Consultoria extra", "valorCentavos", 123456, "primeiroVencimento", HOJE.plusDays(11).toString(),
                "parcelas", 1), 201);
        return cobranca(aluno);
    }

    private long eventos(String acao) throws Exception {
        return api.get("/auditoria?acao=" + acao, admin, 200).path("total").asLong();
    }

    // ---- cartão antigo ----

    @Test
    void cartaoAntigoNaoExecutaNemConfirmaEATelaSegueFazendo() throws Exception {
        UUID aluno = api.criarAluno(admin, "Bruna Fictícia");
        api.convidarEEntrar(admin, aluno);
        JsonNode c = cobrar(aluno);
        String cobranca = c.path("id").asString();
        long versao = c.path("versao").asLong();
        String plano = api.post("/alunos/" + aluno + "/planos-treino", admin, Map.of("titulo", "Treino fictício"), 200)
                .at("/plano/id").asString();
        long versaoDoPlano = api.get("/planos-treino/" + plano, admin, 200).at("/plano/versao").asLong();
        String conversa = novaConversa();
        LocalDate novo = HOJE.plusDays(43);

        String vencimento = cartaoAntigo(conversa, aluno, "COBRANCA_VENCIMENTO", cobranca, versao, novo, null);
        String pagamento = cartaoAntigo(conversa, aluno, "COBRANCA_PAGAMENTO", cobranca, versao, HOJE, "PIX_DIRETO");
        String exclusao = cartaoAntigo(conversa, aluno, "TREINO_EXCLUIR", plano, versaoDoPlano, null, null);
        String acesso = cartaoAntigo(conversa, aluno, "ACESSO_DESATIVAR", aluno.toString(), 0, null, null);

        recusada(executar(admin, "POST", "/cobrancas/" + cobranca + "/vencimento",
                Map.of("vencimento", novo.toString(), "versao", versao), vencimento));
        recusada(executar(admin, "POST", "/cobrancas/" + cobranca + "/baixa-manual",
                Map.of("data", HOJE.toString(), "forma", "PIX_DIRETO", "versao", versao), pagamento));
        recusada(executar(admin, "DELETE", "/planos-treino/" + plano + "?versao=" + versaoDoPlano, null, exclusao));
        recusada(executar(admin, "POST", "/alunos/" + aluno + "/acesso/desativar", null, acesso));
        // qualquer valor no cabeçalho: nunca passa para a rota
        for (String cabecalho : List.of("", "não é um id", UUID.randomUUID().toString())) {
            recusada(executar(admin, "DELETE", "/planos-treino/" + plano, null, cabecalho));
        }

        // As rotas do cartão recusam igual para o dono, para outra consultoria e para id que não existe.
        for (JsonNode login : List.of(admin, api.novoTreinador())) {
            for (String id : List.of(vencimento, UUID.randomUUID().toString())) {
                String rota = "/agente/propostas/" + id;
                api.get(rota, login, 409);
                api.post(rota + "/confirmar", login, Map.of("etapa", 1), 409);
                api.post(rota + "/confirmar", login, Map.of("etapa", 2), 409);
                api.post(rota + "/recusar", login, null, 409);
            }
        }
        api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens").forEach(m -> {
            assertThat(m.path("acoes").isArray()).isTrue();
            assertThat(m.path("acoes")).isEmpty();
        });

        assertThat(cobranca(aluno).path("vencimento").asString()).isEqualTo(HOJE.plusDays(11).toString());
        assertThat(cobranca(aluno).path("situacao").asString()).isEqualTo("ABERTA");
        assertThat(api.get("/alunos/" + aluno + "/planos-treino", admin, 200)).hasSize(1);
        assertThat(eventos("ALUNO_ACESSO_DESATIVADO") + eventos("PLANO_EXCLUIDO") + eventos("COBRANCA_VENCIMENTO_ALTERADO")).isZero();

        // Sem o cabeçalho, a mesma rota da tela funciona e o evento é da pessoa.
        api.post("/cobrancas/" + cobranca + "/vencimento", admin, Map.of("vencimento", novo.toString(), "versao", versao), 200);
        assertThat(cobranca(aluno).path("vencimento").asString()).isEqualTo(novo.toString());
        assertThat(api.get("/auditoria?acao=COBRANCA_VENCIMENTO_ALTERADO", admin, 200).path("itens").get(0).path("aPedidoDe").isNull())
                .isTrue();
    }

    @Test
    void anonimizarOAlunoApagaAConversaComOCartaoAntigo() throws Exception {
        UUID aluno = api.criarAluno(admin, "Paula Fictícia");
        String conversa = novaConversa();
        cartaoAntigo(conversa, aluno, "ACESSO_DESATIVAR", aluno.toString(), 0, null, null);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Paula Fictícia"), 200);

        api.get("/agente/conversas/" + conversa, admin, 404);
        assertThat(jdbc.queryForObject("select count(*) from agente_proposta where aluno_id = ?", Integer.class, aluno)).isZero();
    }
}
