package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O próximo toque abaixo da resposta: a conversa do aluno (com a lista, quando há dois com o mesmo nome) e a tela que faz o que o
 * assistente não faz. Permissão, carteira e outra consultoria. Provedor simulado, dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteCaminhoIntegrationTest extends AbstractIntegrationTest {

    private static final String TELEFONE = "11987654321";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void naConversaGeralOfereceAConversaDoAlunoSoParaQuemOVe() throws Exception {
        UUID id = api.criarAluno(admin, "Aluno Fictício Oferta");

        JsonNode sugeridos = oferecer(admin, conversa(admin), id).path("alunosSugeridos");

        assertThat(sugeridos).hasSize(1);
        assertThat(sugeridos.get(0).path("id").asString()).isEqualTo(id.toString());
        assertThat(sugeridos.get(0).path("nome").asString()).isEqualTo("Aluno Fictício Oferta");
        assertThat(oferecer(admin, conversaDe(admin, id), id).path("alunosSugeridos")).isEmpty();
        for (JsonNode semAlcance : List.of(api.novoTreinador(), membro(true, "ALUNO_LER"))) {
            assertThat(oferecer(semAlcance, conversa(semAlcance), id).path("alunosSugeridos")).isEmpty();
        }
    }

    @Test
    void doisAlunosComOMesmoNomeViramListaEOQueOsDistingueNaoVaiAoProvedor() throws Exception {
        UUID um = comTelefone("João Fictício");
        UUID outro = api.criarAluno(admin, "joao  ficticio");
        api.criarAluno(admin, "João Fictício Filho");
        api.criarAluno(api.novoTreinador(), "João Fictício");

        // o modelo só mandou um: o servidor acha o homônimo, sem acento nem caixa, e só nesta consultoria
        JsonNode r = oferecer(admin, conversa(admin), um);

        assertThat(r.path("alunosSugeridos")).hasSize(2);
        assertThat(ids(r)).containsExactlyInAnyOrder(um.toString(), outro.toString());
        assertThat(r.path("alunosSugeridos").toString()).contains("98765-4321");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isNotEmpty().noneMatch(e -> e.replaceAll("\\D", "").contains(TELEFONE));
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Há 2 alunos para este nome");
    }

    @Test
    void oHomonimoForaDaCarteiraNaoEntraNaLista() throws Exception {
        api.criarAluno(admin, "Maria Fictícia");
        JsonNode travado = membro(true, "ALUNO_LER", "ALUNO_ALTERAR");
        UUID dela = api.criarAluno(travado, "Maria Fictícia");

        JsonNode r = oferecer(travado, conversa(travado), dela);

        assertThat(ids(r)).containsExactly(dela.toString());
    }

    @Test
    void variosAlunosParaONomeEscritoViramLista() throws Exception {
        UUID silva = api.criarAluno(admin, "Pedro Fictício Silva");
        UUID souza = api.criarAluno(admin, "Pedro Fictício Souza");

        assertThat(ids(oferecer(admin, conversa(admin), silva, souza))).containsExactly(silva.toString(), souza.toString());
    }

    @Test
    void oQueOOverNaoFazViraOBotaoDaTelaCerta() throws Exception {
        UUID id = api.criarAluno(admin, "Aluno Fictício Destino");

        JsonNode publicar = mostrar(admin, conversaDe(admin, id), Map.of("tela", "PLANOS_DO_ALUNO")).path("destino");
        assertThat(publicar.path("tela").asString()).isEqualTo("PLANOS_DO_ALUNO");
        assertThat(publicar.path("alunoId").asString()).isEqualTo(id.toString());
        assertThat(publicar.path("aluno").asString()).isEqualTo("Aluno Fictício Destino");

        JsonNode cobrar = mostrar(admin, conversa(admin), Map.of("tela", "COBRANCAS")).path("destino");
        assertThat(cobrar.path("tela").asString()).isEqualTo("COBRANCAS");
        assertThat(cobrar.path("alunoId").isNull()).isTrue();

        // na conversa de um aluno é sempre ele, ainda que o modelo mande outro
        UUID outro = api.criarAluno(admin, "Outro Aluno Fictício");
        assertThat(mostrar(admin, conversaDe(admin, id), Map.of("tela", "ACESSO_DO_ALUNO", "quem", outro.toString()))
                .at("/destino/alunoId").asString()).isEqualTo(id.toString());
        assertThat(mostrar(admin, conversa(admin), Map.of("tela", "https://exemplo.test")).path("destino").isNull()).isTrue();
    }

    @Test
    void semPermissaoOuSemAlcanceNaoHaBotao() throws Exception {
        UUID id = api.criarAluno(admin, "Aluno Fictício Reservado");
        JsonNode soLe = membro(false, "ALUNO_LER", "TREINO_LER", "FINANCEIRO_LER");
        // quatro: a franquia de teste dá cinco respostas por consultoria; os outros códigos estão em FerramentasDeCaminhoTest
        for (String tela : List.of("PLANOS_DO_ALUNO", "ACESSO_DO_ALUNO", "COBRANCAS", "EQUIPE")) {
            assertThat(mostrar(soLe, conversaDe(soLe, id), Map.of("tela", tela)).path("destino").isNull()).as(tela).isTrue();
            assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("pedir a quem administra");
        }
        for (JsonNode semAlcance : List.of(api.novoTreinador(), membro(true, "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR"))) {
            JsonNode r = mostrar(semAlcance, conversa(semAlcance), Map.of("tela", "PLANOS_DO_ALUNO", "quem", id.toString()));
            assertThat(r.path("destino").isNull()).isTrue();
            assertThat(r.toString()).doesNotContain("Aluno Fictício Reservado");
        }
    }

    @Test
    void comHomonimoATelaDoAlunoPerguntaQual() throws Exception {
        UUID um = api.criarAluno(admin, "Rita Fictícia");
        UUID outra = api.criarAluno(admin, "Rita Fictícia");

        JsonNode r = mostrar(admin, conversa(admin), Map.of("tela", "PLANOS_DO_ALUNO", "quem", um.toString()));

        assertThat(r.path("destino").isNull()).isTrue();
        assertThat(ids(r)).containsExactlyInAnyOrder(um.toString(), outra.toString());
    }

    @Test
    void aConversaRelidaDizOQueCadaRespostaGastou() throws Exception {
        String conversa = conversa(admin);
        long gasto = enviar(admin, conversa, "Dúvida fictícia").at("/creditos/consumidos").asLong();

        JsonNode mensagens = api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens");

        assertThat(gasto).isPositive();
        assertThat(mensagens.get(0).path("creditos").isNull()).isTrue();
        assertThat(mensagens.get(1).path("creditos").asLong()).isEqualTo(gasto);
    }

    // ---- apoio ----

    private List<String> ids(JsonNode resposta) {
        List<String> ids = new ArrayList<>();
        resposta.path("alunosSugeridos").forEach(a -> ids.add(a.path("id").asString()));
        return ids;
    }

    private JsonNode oferecer(JsonNode login, String conversa, UUID... alunos) throws Exception {
        return usar(login, conversa, "oferecer_conversa_do_aluno", Map.of("quem", List.of(alunos)));
    }

    private JsonNode mostrar(JsonNode login, String conversa, Map<String, String> entrada) throws Exception {
        return usar(login, conversa, "mostrar_onde_fica", entrada);
    }

    private JsonNode usar(JsonNode login, String conversa, String ferramenta, Map<String, ?> entrada) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t1", ferramenta, json.writeValueAsString(entrada)),
                ProvedorDoAgenteDeTeste.texto("Veja abaixo."));
        return enviar(login, conversa, "Pedido fictício");
    }

    private JsonNode enviar(JsonNode login, String conversa, String texto) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), 200);
    }

    private String conversa(JsonNode login) throws Exception {
        return api.post("/agente/conversas", login, null, 200).path("id").asString();
    }

    private String conversaDe(JsonNode login, UUID aluno) throws Exception {
        return api.post("/agente/conversas", login, Map.of("alunoId", aluno.toString()), 200).path("id").asString();
    }

    private UUID comTelefone(String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "telefone", TELEFONE), 200).path("id").asString());
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        List<String> lista = new ArrayList<>(List.of(permissoes));
        lista.add("AGENTE_USAR");
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil fictício " + UUID.randomUUID(), "permissoes", Set.copyOf(lista),
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
