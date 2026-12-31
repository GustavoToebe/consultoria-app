package br.com.treinos.api.alunos;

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

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Profissão do aluno: ficha e "Meus dados", LGPD, destino PROFISSAO (anamnese e inscrição, e a pergunta de id terminado em
 * "profissao" das versões antigas), preenchimento de quem já respondeu e o filtro em Alunos e Interessados. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ProfissaoIntegrationTest extends AbstractIntegrationTest {

    private static final String LONGA = "p".repeat(81);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    // ---- apoio ----

    private static Map<String, Object> mapa(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return m;
    }

    private String aluno(JsonNode quem, String profissao) throws Exception {
        return api.post("/alunos", quem, mapa("nome", "Aluno Fictício " + UUID.randomUUID().toString().substring(0, 8),
                "profissao", profissao), 200).path("id").asString();
    }

    private String daFicha(String aluno) throws Exception {
        return api.get("/alunos/" + aluno, treinador, 200).path("profissao").asString("");
    }

    private void apagarNoBanco(String aluno) {
        banco.update("update aluno set profissao = null where id = ?::uuid", aluno);
    }

    private JsonNode questionario(String finalidade, Map<String, Object> pergunta) throws Exception {
        String nome = "Formulário fictício " + UUID.randomUUID();
        JsonNode q = api.post("/questionarios", treinador, mapa("nome", nome, "origem", "VAZIO", "finalidade", finalidade), 200);
        String id = q.path("id").asString();
        String uid = q.path("rascunho").path("secoes").isEmpty() ? "s1" : q.path("rascunho").path("secoes").get(0).path("uid").asString();
        JsonNode salvo = api.put("/questionarios/" + id, treinador, mapa("nome", nome, "versao", q.path("versao").asLong(),
                "conteudo", mapa("instrucoes", List.of(), "secoes",
                        List.of(mapa("uid", uid, "titulo", "Sobre você", "perguntas", List.of(pergunta))))), 200);
        return api.post("/questionarios/" + id + "/publicar", treinador,
                mapa("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);
    }

    /** Pergunta de texto; com {@code destino} liga à ficha. Sem ele, é o id que a faz ser reconhecida (versão antiga). */
    private static Map<String, Object> pergunta(String id, String destino) {
        Map<String, Object> p = mapa("id", id, "tipo", "TEXTO", "rotulo", "Qual a sua profissão?", "obrigatoria", false);
        if (destino != null) p.put("destino", destino);
        return p;
    }

    /** Atribui a anamnese ao aluno e envia a resposta como ele. */
    private JsonNode responderAnamnese(String aluno, JsonNode q, String id, String resposta, int status) throws Exception {
        JsonNode a = api.post("/alunos/" + aluno + "/anamneses", treinador, mapa("questionarioId", q.path("id").asString()), 200)
                .path("anamnese");
        JsonNode login = api.convidarEEntrar(treinador, UUID.fromString(aluno));
        api.post("/aluno/anamnese/" + a.path("id").asString() + "/enviar", login,
                mapa("questionarioVersaoId", a.path("questionarioVersaoId").asString(), "respostas", mapa(id, resposta)), status);
        return a;
    }

    /** Publica o formulário como padrão de inscrição, abre o link e devolve [código, versão]. */
    private String[] linkDeInscricao(Map<String, Object> pergunta) throws Exception {
        JsonNode q = questionario("INSCRICAO", pergunta);
        api.post("/questionarios/" + q.path("id").asString() + "/padrao", treinador, null, 200);
        JsonNode atual = api.get("/inscricoes/configuracao", treinador, 200);
        String codigo = api.put("/inscricoes/configuracao", treinador, mapa("aberta", true,
                "versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong()), 200).path("codigo").asString();
        JsonNode perguntas = api.get("/publico/inscricoes/" + codigo, null, 200).path("perguntas");
        assertThat(perguntas.toString()).doesNotContain("\"destino\":\"");
        return new String[] {codigo, perguntas.path("versaoId").asString()};
    }

    /** Inscreve pela página pública e devolve o id da inscrição. */
    private String inscrever(String[] link, String id, String profissao) throws Exception {
        String nome = "Pessoa Fictícia " + UUID.randomUUID().toString().substring(0, 8);
        api.post("/publico/inscricoes/" + link[0], null, mapa("nome", nome, "whatsapp", "11987654321",
                "questionarioVersaoId", link[1], "respostas", profissao == null ? Map.of() : mapa(id, profissao)), 202);
        return banco.queryForObject("select id::text from inscricao where nome = ?", String.class, nome);
    }

    private String aceitar(String inscricao) throws Exception {
        return aceitar(inscricao, null);
    }

    /** Sem anamnese escolhida, o aceite grava as respostas da inscrição como anamnese já enviada. */
    private String aceitar(String inscricao, String anamnese) throws Exception {
        long versao = api.get("/inscricoes/" + inscricao, treinador, 200).path("versao").asLong();
        return api.post("/inscricoes/" + inscricao + "/aceitar", treinador,
                mapa("convidar", false, "versao", versao, "semCobranca", true, "anamneseQuestionarioId", anamnese), 200).path("alunoId").asString();
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, mapa("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", Set.of(permissoes), "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                mapa("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                mapa("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static List<String> opcoes(JsonNode profissoes) {
        List<String> linhas = new ArrayList<>();
        profissoes.path("itens").forEach(o -> linhas.add(o.path("nome").asString() + " " + o.path("total").asLong()));
        linhas.add("não informada " + profissoes.path("naoInformada").asLong());
        return linhas;
    }

    private long total(String caminho) throws Exception {
        return api.get(caminho, treinador, 200).path("total").asLong();
    }

    // ---- ficha, meus dados e LGPD ----

    @Test
    void fichaMeusDadosExportacaoEAnonimizacao() throws Exception {
        String id = aluno(treinador, "  Engenheira civil ");
        assertThat(daFicha(id)).isEqualTo("Engenheira civil");
        api.post("/alunos", treinador, mapa("nome", "Aluno Fictício Longo", "profissao", LONGA), 400);

        JsonNode ficha = api.get("/alunos/" + id, treinador, 200);
        Map<String, Object> corpo = mapa("nome", ficha.path("nome").asString(), "versao", ficha.path("versao").asLong());
        JsonNode semCampo = api.put("/alunos/" + id, treinador, corpo, 200);
        assertThat(semCampo.path("profissao").asString()).isEqualTo("Engenheira civil");

        JsonNode login = api.convidarEEntrar(treinador, UUID.fromString(id));
        JsonNode meus = api.get("/aluno/meus-dados", login, 200);
        assertThat(meus.path("profissao").asString()).isEqualTo("Engenheira civil");
        JsonNode mudou = api.put("/aluno/meus-dados", login,
                mapa("profissao", "Arquiteta", "versao", meus.path("versao").asLong()), 200);
        assertThat(mudou.path("profissao").asString()).isEqualTo("Arquiteta");
        assertThat(mudou.path("versao").asLong()).isEqualTo(meus.path("versao").asLong() + 1);
        assertThat(api.put("/aluno/meus-dados", login, mapa("versao", mudou.path("versao").asLong()), 200)
                .path("profissao").asString()).isEqualTo("Arquiteta");
        assertThat(banco.queryForList("select resumo from auditoria where entidade_id = ?::uuid", String.class, id))
                .noneMatch(r -> r.contains("Arquiteta") || r.contains("Engenheira"));

        assertThat(api.get("/alunos/" + id + "/exportacao", treinador, 200).path("cadastro").path("profissao").asString())
                .isEqualTo("Arquiteta");
        api.patch("/alunos/" + id + "/situacao", treinador, mapa("ativo", false), 200);
        api.post("/alunos/" + id + "/anonimizar", treinador, mapa("nomeConfirmado", ficha.path("nome").asString()), 200);
        assertThat(banco.queryForObject("select profissao from aluno where id = ?::uuid", String.class, id)).isNull();
    }

    // ---- destino na anamnese ----

    @Test
    void anamnesePreencheOVazioEDiferenteViraAlteracao() throws Exception {
        JsonNode q = questionario("ANAMNESE", pergunta("trabalho", "PROFISSAO"));
        String vazio = aluno(treinador, null);
        responderAnamnese(vazio, q, "trabalho", "Professora", 200);
        assertThat(daFicha(vazio)).isEqualTo("Professora");

        String igual = aluno(treinador, "Médica");
        JsonNode a = responderAnamnese(igual, q, "trabalho", "medica", 200);
        assertThat(api.get("/anamneses/" + a.path("id").asString(), treinador, 200).path("alteracoes")).isEmpty();

        String diferente = aluno(treinador, "Médica");
        JsonNode b = responderAnamnese(diferente, q, "trabalho", "Advogada", 200);
        JsonNode pendencia = api.get("/anamneses/" + b.path("id").asString(), treinador, 200).path("alteracoes").get(0);
        assertThat(pendencia.path("destino").asString()).isEqualTo("PROFISSAO");
        assertThat(pendencia.path("situacao").asString()).isEqualTo("PENDENTE");
        assertThat(daFicha(diferente)).isEqualTo("Médica");
        api.post("/anamneses/" + b.path("id").asString() + "/alteracoes/" + pendencia.path("id").asString() + "/aplicar",
                treinador, null, 200);
        assertThat(daFicha(diferente)).isEqualTo("Advogada");

        // Com o destino, o campo da resposta tem o limite da ficha.
        responderAnamnese(aluno(treinador, null), q, "trabalho", LONGA, 422);
    }

    @Test
    void versaoAntigaEReconhecidaPeloIdENaoCortaRespostaLonga() throws Exception {
        JsonNode q = questionario("ANAMNESE", pergunta("sua-profissao", null));
        String curta = aluno(treinador, null);
        responderAnamnese(curta, q, "sua-profissao", "Contador", 200);
        assertThat(daFicha(curta)).isEqualTo("Contador");

        String longa = aluno(treinador, null);
        responderAnamnese(longa, q, "sua-profissao", LONGA, 200);
        assertThat(daFicha(longa)).isEmpty();
    }

    // ---- inscrição, filtro em Interessados e aceite ----

    @Test
    void interessadosFiltramPorProfissaoEOAceiteLevaParaAFicha() throws Exception {
        String[] link = linkDeInscricao(pergunta("ocupacao", "PROFISSAO"));
        String medica = inscrever(link, "ocupacao", "Médica");
        inscrever(link, "ocupacao", "medica");
        inscrever(link, "ocupacao", "Advogado");
        inscrever(link, "ocupacao", null);
        String longa = inscrever(link, "ocupacao", LONGA); // o envio não é recusado; só não serve à ficha

        assertThat(api.get("/inscricoes/" + medica, treinador, 200).path("profissao").asString()).isEqualTo("Médica");
        assertThat(total("/inscricoes?profissao=MEDICA")).isEqualTo(2);
        JsonNode segunda = api.get("/inscricoes?profissao=medica&profissao=Advogado&tamanho=2&pagina=1", treinador, 200);
        assertThat(segunda.path("total").asLong()).isEqualTo(3);
        assertThat(segunda.path("itens")).hasSize(1);
        assertThat(total("/inscricoes?profissao=NAO_INFORMADA")).isEqualTo(2);
        assertThat(total("/inscricoes?profissao=inexistente")).isZero();
        assertThat(api.get("/inscricoes/contagens?profissao=medica", treinador, 200).path("abertas").asLong()).isEqualTo(2);
        assertThat(opcoes(api.get("/inscricoes/profissoes?profissao=medica", treinador, 200)))
                .containsExactly("Advogado 1", "Médica 2", "não informada 2");

        JsonNode outra = api.novoTreinador();
        assertThat(api.get("/inscricoes?profissao=medica", outra, 200).path("total").asLong()).isZero();
        assertThat(opcoes(api.get("/inscricoes/profissoes", outra, 200))).containsExactly("não informada 0");
        api.get("/inscricoes/profissoes", membro(false, "ALUNO_LER"), 403);

        String virou = aceitar(medica);
        assertThat(daFicha(virou)).isEqualTo("Médica");
        assertThat(daFicha(aceitar(longa))).isEmpty();
        assertThat(total("/inscricoes?situacao=ACEITA&profissao=medica")).isEqualTo(1);
        // Na aceita vale a ficha, também no filtro.
        banco.update("update aluno set profissao = 'Dentista' where id = ?::uuid", virou);
        assertThat(total("/inscricoes?situacao=ACEITA&profissao=dentista")).isEqualTo(1);
        assertThat(total("/inscricoes?situacao=TODAS&profissao=medica")).isEqualTo(1);

        // "Só os próprios alunos": a aceita de outro responsável some da lista, das contagens e das opções.
        JsonNode travado = membro(true, "ALUNO_LER", "INSCRICAO_LER");
        assertThat(api.get("/inscricoes?situacao=ACEITA&profissao=dentista", travado, 200).path("total").asLong()).isZero();
        assertThat(api.get("/inscricoes/contagens?profissao=dentista", travado, 200).path("porSituacao").path("ACEITA").asLong()).isZero();
        assertThat(opcoes(api.get("/inscricoes/profissoes?situacao=ACEITA", travado, 200))).containsExactly("não informada 0");
        // Sem ALUNO_LER a aceita não diz a profissão.
        JsonNode semAluno = membro(false, "INSCRICAO_LER");
        assertThat(opcoes(api.get("/inscricoes/profissoes?situacao=ACEITA", semAluno, 200))).containsExactly("não informada 2");
        assertThat(api.get("/inscricoes?situacao=ACEITA&profissao=dentista", semAluno, 200).path("total").asLong()).isZero();
    }

    // ---- filtro em Alunos ----

    @Test
    void alunosFiltramPorProfissaoComTravaEOutraConsultoria() throws Exception {
        aluno(treinador, "Médica");
        aluno(treinador, "medica");
        aluno(treinador, "Médica");
        aluno(treinador, "Engenheiro, civil");
        aluno(treinador, null);

        assertThat(total("/alunos?profissao=MEDICA")).isEqualTo(3);
        assertThat(total("/alunos?profissao=Engenheiro, civil")).isEqualTo(1);
        assertThat(total("/alunos?profissao=medica&profissao=NAO_INFORMADA")).isEqualTo(4);
        JsonNode segunda = api.get("/alunos?profissao=medica&tamanho=2&pagina=1", treinador, 200);
        assertThat(segunda.path("total").asLong()).isEqualTo(3);
        assertThat(segunda.path("itens")).hasSize(1);
        assertThat(opcoes(api.get("/alunos/profissoes", treinador, 200)))
                .containsExactly("Engenheiro, civil 1", "Médica 3", "não informada 1");

        JsonNode travado = membro(true, "ALUNO_LER");
        assertThat(opcoes(api.get("/alunos/profissoes", travado, 200))).containsExactly("não informada 0");
        assertThat(api.get("/alunos?profissao=medica", travado, 200).path("total").asLong()).isZero();
        JsonNode outra = api.novoTreinador();
        assertThat(opcoes(api.get("/alunos/profissoes", outra, 200))).containsExactly("não informada 0");
        assertThat(api.get("/alunos?profissao=medica", outra, 200).path("total").asLong()).isZero();
    }

    // ---- preenchimento de quem já respondeu ----

    @Test
    void preenchimentoSoCompletaOVazioERepetirNaoMuda() throws Exception {
        JsonNode anamnese = questionario("ANAMNESE", pergunta("sua-profissao", null));
        String pelaAnamnese = aluno(treinador, null);
        responderAnamnese(pelaAnamnese, anamnese, "sua-profissao", "Contador", 200);
        apagarNoBanco(pelaAnamnese);
        String comOutra = aluno(treinador, null);
        responderAnamnese(comOutra, anamnese, "sua-profissao", "Motorista", 200);
        banco.update("update aluno set profissao = 'Piloto' where id = ?::uuid", comOutra);
        String acima = aluno(treinador, null);
        responderAnamnese(acima, anamnese, "sua-profissao", LONGA, 200);
        String[] link = linkDeInscricao(pergunta("profissao", null));
        // Com uma anamnese escolhida no aceite (pendente), a única resposta é a da inscrição.
        String pelaInscricao = aceitar(inscrever(link, "profissao", "Cozinheira"), anamnese.path("id").asString());
        apagarNoBanco(pelaInscricao);

        api.post("/alunos/profissoes/preencher",
                membro(false, "ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_SENSIVEL_LER", "INSCRICAO_LER"), null, 403); // falta ANAMNESE_LER
        JsonNode outra = api.post("/alunos/profissoes/preencher", api.novoTreinador(), null, 200);
        assertThat(outra.path("pelaAnamnese").asInt() + outra.path("pelaInscricao").asInt()).isZero();
        assertThat(daFicha(pelaAnamnese)).isEmpty();

        JsonNode r = api.post("/alunos/profissoes/preencher", treinador, null, 200);
        Map<String, Integer> quantidades = new HashMap<>();
        for (String c : List.of("pelaAnamnese", "pelaInscricao", "acimaDoLimite")) quantidades.put(c, r.path(c).asInt());
        assertThat(quantidades).isEqualTo(Map.of("pelaAnamnese", 1, "pelaInscricao", 1, "acimaDoLimite", 1));
        assertThat(daFicha(pelaAnamnese)).isEqualTo("Contador");
        assertThat(daFicha(pelaInscricao)).isEqualTo("Cozinheira");
        assertThat(daFicha(comOutra)).isEqualTo("Piloto");
        assertThat(daFicha(acima)).isEmpty();

        JsonNode denovo = api.post("/alunos/profissoes/preencher", treinador, null, 200);
        assertThat(denovo.path("pelaAnamnese").asInt() + denovo.path("pelaInscricao").asInt()).isZero();
        assertThat(banco.queryForList("select resumo from auditoria where acao = 'ALUNO_PROFISSOES_PREENCHIDAS' "
                + "and consultoria_id = (select consultoria_id from aluno where id = ?::uuid)", String.class, pelaAnamnese))
                .singleElement().asString().doesNotContain("Contador").doesNotContain("Cozinheira");
    }
}
