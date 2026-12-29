package br.com.treinos.api.inscricoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V248: oferta no link de inscrição (plano, teste, modelo de treino, validade e limite) e prazo de acesso do aluno (teste
 * e liberação por fora). Cinco caminhos com dados fictícios: cadastro sem cobrança, teste que vence sem conversão,
 * conversão paga, liberação por fora renovada e link revogado. Nenhuma operação financeira real.
 */
@AutoConfigureMockMvc
class OfertaDeInscricaoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;
    private String codigo;
    private String questionario;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("aberta", true);
        corpo.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        codigo = api.put("/inscricoes/configuracao", admin, corpo, 200).path("codigo").asString();
        questionario = pagina(200).path("questionarioId").asString();
    }

    @Test
    void cadastroPeloTesteEntregaUmaCopiaPublicadaSemCobrarEUmaVezSo() throws Exception {
        String plano = criarPlano("Mensal");
        String outroPlano = criarPlano("Outro");
        String modelo = criarModelo();
        Map<String, Object> oferta = oferta();
        oferta.put("planoComercialId", plano);
        oferta.put("categoria", "Consultoria on-line");
        oferta.put("diasDeTeste", 7);
        oferta.put("modeloReceitaId", modelo);
        oferta.put("publicarModelo", true);
        assertThat(salvarOferta(oferta, 200).path("versao").asInt()).isEqualTo(1);
        salvarOferta(oferta, 409); // a versão que a tela tinha ficou velha

        JsonNode pagina = pagina(200);
        assertThat(pagina.path("perguntarPlano").asBoolean()).isFalse();
        assertThat(pagina.path("planos")).isEmpty();
        assertThat(pagina.path("oferta").path("plano").path("id").asString()).isEqualTo(plano);
        assertThat(pagina.path("oferta").path("plano").path("valorCentavos").asLong()).isPositive();
        assertThat(pagina.path("oferta").path("temTreino").asBoolean()).isTrue();

        // O plano do corpo é ignorado, e o reenvio não cria outra inscrição.
        Map<String, Object> envio = envio();
        envio.put("planoComercialId", outroPlano);
        inscrever(envio, 202);
        inscrever(envio, 202);
        String whatsapp = (String) envio.get("whatsapp");
        JsonNode itens = api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens");
        assertThat(itens).hasSize(1);
        String id = itens.get(0).path("id").asString();
        JsonNode detalhe = api.get("/inscricoes/" + id, admin, 200);
        assertThat(detalhe.path("planoComercialId").asString()).isEqualTo(plano);
        assertThat(detalhe.path("oferta").path("diasDeTeste").asInt()).isEqualTo(7);

        // Reenvio corrigido não é repetição; oferta que a pessoa não viu (outra versão ou nenhuma) é 409.
        envio.put("email", "corrigido@teste.local");
        inscrever(envio, 202);
        assertThat(api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens")).hasSize(2);
        envio.put("ofertaVersao", 99);
        inscrever(envio, 409);
        envio.remove("ofertaVersao");
        inscrever(envio, 409);

        Map<String, Object> aprovacao = new HashMap<>();
        aprovacao.put("versao", detalhe.path("versao").asLong());
        aprovacao.put("modoFinanceiro", "TESTE");
        JsonNode aprovado = api.post("/inscricoes/" + id + "/aprovar", admin, aprovacao, 200);
        UUID aluno = UUID.fromString(aprovado.path("alunoId").asString());
        assertThat(aprovado.path("contratacaoId").isNull()).isTrue();
        assertThat(aprovado.path("treino").asString()).isEqualTo("PUBLICADO");
        assertThat(aprovado.path("acessoAte").asString()).isEqualTo(PoliticaDeAcesso.hoje().plusDays(6).toString());
        api.post("/inscricoes/" + id + "/aprovar", admin, aprovacao, 409);

        assertThat(contar("plano_treino", aluno)).isEqualTo(1);
        assertThat(contar("cobranca_aluno", aluno)).isZero();
        JsonNode acesso = api.get("/alunos/" + aluno + "/acesso-ate", admin, 200);
        assertThat(acesso.path("origem").asString()).isEqualTo("TESTE");
        assertThat(acesso.path("motivoBloqueio").isNull()).isTrue();

        // Mudar o modelo depois não toca no plano publicado; a oferta avisa que a cópia ficou para trás.
        JsonNode receita = api.get("/receitas?tipo=PLANO_TREINO", admin, 200);
        assertThat(receita.toString()).contains(modelo);
        api.put("/receitas/" + modelo + "/conteudo", admin,
                Map.of("nome", "Modelo alterado", "conteudo", conteudoDoTreino("Outro objetivo"), "versao", versaoDa(receita, modelo)), 200);
        assertThat(lerOferta(200).path("modeloDesatualizado").asBoolean()).isTrue();
        assertThat(banco.queryForObject("select count(*) from plano_treino_versao v join plano_treino p on p.id = v.plano_id "
                + "where p.aluno_id = ?", Integer.class, aluno)).isEqualTo(1);
    }

    @Test
    void testeVencidoFechaOAcessoSemDividaEAContratacaoReabre() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluna Fictícia");
        JsonNode sessao = api.convidarEEntrar(admin, aluno);
        LocalDate hoje = PoliticaDeAcesso.hoje();

        // O último dia é inclusivo.
        definirPrazo(aluno, hoje, "TESTE");
        api.get("/aluno/painel", sessao, 200);

        definirPrazo(aluno, hoje.minusDays(1), "TESTE");
        assertThat(api.get("/aluno/painel", sessao, 403).path("codigo").asString()).isEqualTo("ACESSO_ENCERRADO");
        api.post("/aluno/agua", sessao, Map.of("data", hoje.toString(), "ml", 200), 403);
        assertThat(api.get("/eu", sessao, 200).path("aluno").path("acessoOrigem").asString()).isEqualTo("TESTE");
        // Do ranking dá para sair mesmo com o prazo vencido; entrar, não.
        String participacao = "/aluno/gamificacao/ranking/participacao";
        assertThat(api.put(participacao, sessao, Map.of("participa", true), 403).path("codigo").asString()).isEqualTo("ACESSO_ENCERRADO");
        api.put(participacao, sessao, Map.of("participa", false), 204);
        api.get("/aluno/financeiro", sessao, 200);
        assertThat(contar("cobranca_aluno", aluno)).isZero();
        assertThat(api.get("/alunos/" + aluno + "/acesso-ate", admin, 200).path("motivoBloqueio").asString()).isEqualTo("TESTE");

        // Conversão: um plano contratado depois substitui o prazo.
        Map<String, Object> contratacao = new HashMap<>();
        contratacao.put("planoComercialId", criarPlano("Mensal"));
        contratacao.put("inicio", hoje.toString());
        contratacao.put("diaVencimento", hoje.getDayOfMonth());
        api.post("/alunos/" + aluno + "/contratacoes", admin, contratacao, 200);
        api.get("/aluno/painel", sessao, 200);
        assertThat(api.get("/eu", sessao, 200).path("aluno").path("acessoAte").isNull()).isTrue();
        JsonNode acesso = api.get("/alunos/" + aluno + "/acesso-ate", admin, 200);
        assertThat(acesso.path("ate").isNull()).isTrue();
        assertThat(acesso.path("contrato").path("renovaEm").isNull()).isFalse();
    }

    @Test
    void liberacaoPorForaRenovaSemCobrancaESoNaPropriaConsultoria() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício");
        JsonNode sessao = api.convidarEEntrar(admin, aluno);
        LocalDate hoje = PoliticaDeAcesso.hoje();

        definirPrazo(aluno, hoje.minusDays(3), "LIBERACAO");
        api.get("/aluno/painel", sessao, 403);
        definirPrazo(aluno, hoje.plusDays(30), "LIBERACAO");
        api.get("/aluno/painel", sessao, 200);
        assertThat(contar("cobranca_aluno", aluno)).isZero();
        definirPrazo(aluno, null, null);
        assertThat(api.get("/alunos/" + aluno + "/acesso-ate", admin, 200).path("ate").isNull()).isTrue();

        JsonNode outra = api.novoTreinador();
        api.get("/alunos/" + aluno + "/acesso-ate", outra, 404);
        api.put("/alunos/" + aluno + "/acesso-ate", outra, Map.of("ate", hoje.toString()), 404);
        api.get("/questionarios/" + questionario + "/link/oferta", outra, 404);
        api.put("/questionarios/" + questionario + "/link/oferta", outra, oferta(), 404);
        api.put("/alunos/" + aluno + "/acesso-ate", sessao, Map.of("ate", hoje.plusDays(90).toString()), 403);
    }

    @Test
    void linkRevogadoVencidoOuLotadoResponde404() throws Exception {
        Map<String, Object> oferta = oferta();
        oferta.put("limiteEntradas", 1);
        salvarOferta(oferta, 200);
        inscrever(envio(), 202);
        pagina(404);
        inscrever(envio(), 404);

        oferta.put("versao", 1);
        assertThat(salvarOferta(oferta, 422).path("fieldErrors").get(0).path("field").asString()).isEqualTo("limiteEntradas");
        oferta.put("limiteEntradas", null);
        oferta.put("validaAte", PoliticaDeAcesso.hoje().toString());
        salvarOferta(oferta, 200);
        pagina(200);
        banco.update("update oferta_inscricao set valida_ate = valida_ate - 1 where questionario_id = ? and versao = 2",
                UUID.fromString(questionario));
        pagina(404);

        // Sem oferta o link volta a ser uma inscrição comum; o código antigo morre com o link novo.
        oferta.put("versao", 2);
        oferta.put("ativa", false);
        salvarOferta(oferta, 200);
        assertThat(pagina(200).path("oferta").isNull()).isTrue();
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        api.post("/inscricoes/configuracao/novo-link", admin, Map.of("versao", atual.path("versao").asLong()), 200);
        pagina(404);
        inscrever(envio(), 404);
    }

    @Test
    void publicarSozinhoNaOfertaExigeQuemPublicaTreino() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil fictício " + UUID.randomUUID(), "soAlunosProprios", false,
                "permissoes", Set.of("INSCRICAO_LER", "INSCRICAO_ALTERAR", "TREINO_LER", "TREINO_ALTERAR", "MODELO_LER")), 200)
                .path("id").asString();
        String convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200).path("codigo").asString();
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite, "senha", ApiDeTeste.SENHA), 200);
        String rota = "/questionarios/" + questionario + "/link/oferta";
        String modelo = criarModelo();
        Map<String, Object> oferta = oferta();
        oferta.put("modeloReceitaId", modelo);
        oferta.put("publicarModelo", true);
        api.put(rota, membro, oferta, 403);
        oferta.put("publicarModelo", false);
        api.put(rota, membro, oferta, 200);
        oferta.put("versao", 1);
        oferta.put("publicarModelo", true);
        api.put(rota, membro, oferta, 403);
        // Quem publica liga; depois, mexer no resto sem tocar na cópia não exige a permissão.
        salvarOferta(oferta, 200);
        oferta.put("versao", 2);
        oferta.put("categoria", "Consultoria on-line");
        api.put(rota, membro, oferta, 200);
        oferta.put("versao", 3);
        oferta.put("atualizarModelo", true);
        api.put(rota, membro, oferta, 403);
    }

    @Test
    void ofertaSoComAnamneseTambemPedeOAprovar() throws Exception {
        JsonNode q = api.post("/questionarios", admin, Map.of("nome", "Anamnese Fictícia", "origem", "FABRICA",
                "modeloFabrica", "ANAMNESE_ESSENCIAL", "finalidade", "ANAMNESE"), 200);
        String anamnese = q.path("id").asString();
        api.post("/questionarios/" + anamnese + "/publicar", admin,
                Map.of("versao", q.path("versao").asLong(), "confirmarAvisos", true), 200);
        Map<String, Object> oferta = oferta();
        oferta.put("anamneseQuestionarioId", anamnese);
        salvarOferta(oferta, 200);
        Map<String, Object> envio = envio();
        inscrever(envio, 202);
        JsonNode item = api.get("/inscricoes?situacao=TODAS&busca=" + envio.get("whatsapp"), admin, 200).path("itens").get(0);
        JsonNode erro = api.post("/inscricoes/" + item.path("id").asString() + "/aceitar", admin,
                Map.of("versao", item.path("versao").asLong(), "convidar", false, "semCobranca", true), 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("USE_APROVAR");
    }

    private Map<String, Object> oferta() {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ativa", true);
        corpo.put("atualizarModelo", false);
        corpo.put("publicarModelo", false);
        return corpo;
    }

    private JsonNode salvarOferta(Map<String, Object> corpo, int esperado) throws Exception {
        return api.put("/questionarios/" + questionario + "/link/oferta", admin, corpo, esperado);
    }

    private JsonNode lerOferta(int esperado) throws Exception {
        return api.get("/questionarios/" + questionario + "/link/oferta", admin, esperado);
    }

    private JsonNode pagina(int esperado) throws Exception {
        return api.get("/publico/inscricoes/" + codigo, null, esperado);
    }

    /** A versão da oferta que a "página" tem agora; nulo sem oferta. */
    private Integer versaoNaTela() throws Exception {
        JsonNode oferta = lerOferta(200);
        return oferta.path("ativa").asBoolean() ? oferta.path("versao").asInt() : null;
    }

    private Map<String, Object> envio() throws Exception {
        Integer versaoNaTela = versaoNaTela();
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", "Pessoa Fictícia");
        corpo.put("whatsapp", "119" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999)));
        corpo.put("ofertaVersao", versaoNaTela);
        return corpo;
    }

    private void inscrever(Map<String, Object> corpo, int esperado) throws Exception {
        api.post("/publico/inscricoes/" + codigo, null, corpo, esperado);
    }

    private String criarPlano(String nome) throws Exception {
        return api.post("/financeiro/planos", admin, Map.of("nome", nome + " " + UUID.randomUUID(), "valorCentavos", 15_000,
                "periodicidade", "MENSAL", "incluiTreino", true, "incluiDieta", false), 200).path("id").asString();
    }

    private JsonNode conteudoDoTreino(String objetivo) throws Exception {
        var treino = ApiDeTeste.treino();
        String exercicio = api.criarExercicio(admin, "Remada " + UUID.randomUUID()).toString();
        return json.readTree(json.writeValueAsString(treino.conteudo())
                .replace(treino.exercicioId().toString(), exercicio).replace("Objetivo fictício", objetivo));
    }

    private String criarModelo() throws Exception {
        return api.post("/receitas", admin, Map.of("tipo", "PLANO_TREINO", "nome", "Modelo Fictício",
                "conteudo", conteudoDoTreino("Objetivo fictício")), 200).path("id").asString();
    }

    private static long versaoDa(JsonNode lista, String id) {
        return lista.valueStream().filter(r -> r.path("id").asString().equals(id)).findFirst().orElseThrow().path("versao").asLong();
    }

    private void definirPrazo(UUID aluno, LocalDate ate, String origem) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ate", ate == null ? null : ate.toString());
        corpo.put("origem", origem);
        api.put("/alunos/" + aluno + "/acesso-ate", admin, corpo, 200);
    }

    private int contar(String tabela, UUID aluno) {
        return banco.queryForObject("select count(*) from " + tabela + " where aluno_id = ?", Integer.class, aluno);
    }
}
