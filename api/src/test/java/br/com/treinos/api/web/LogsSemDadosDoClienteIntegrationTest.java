package br.com.treinos.api.web;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.Documentos;
import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.LoggerContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.ILoggerFactory;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Nenhum erro de entrada joga no log o que o cliente digitou: cada caso manda valores sentinela (ou CPF/e-mail fictícios) por um
 * caminho de erro (400 de validação, 400 de JSON, 422, 409) e confere que a saída do processo não os traz, nem o texto padrão do
 * Spring ("Field error in object", "rejected value"). O caso do 422 prova que a captura funciona (a linha do tratador aparece).
 * Só dados fictícios.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class LogsSemDadosDoClienteIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private static void semDados(CapturedOutput saida, String... sentinelas) {
        assertThat(saida.getAll()).doesNotContain(sentinelas).doesNotContainIgnoringCase("rejected value")
                .doesNotContain("Field error in object");
    }

    @Test
    void validacaoDeCampoDo400NaoLogaOValorRecusado(CapturedOutput saida) throws Exception {
        String email = "SENT-email-9f3a";
        String nome = "SENT-nome-9f3a" + "x".repeat(120);
        String corpo = json.writeValueAsString(Map.of("nomeConsultoria", "SENT-consultoria-9f3a", "nome", nome, "email", email));

        int status = mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andReturn().getResponse().getStatus();

        assertThat(status).isEqualTo(400);
        semDados(saida, "SENT-email-9f3a", "SENT-nome-9f3a", "SENT-consultoria-9f3a");
    }

    @Test
    void dadosDeCobrancaRecusadosOuAceitosNaoVaoALog(CapturedOutput saida) throws Exception {
        String email = ApiDeTeste.emailUnico("sent-cobranca");
        Map<String, Object> corpo = ApiDeTeste.pedidoDeCadastro("Consultoria Fictícia", "Pessoa Fictícia", email);
        corpo.put("documento", "SENT-doc-77");
        corpo.put("whatsapp", "SENT-zap-77");
        corpo.put("cep", "SENT-cep");
        corpo.put("logradouro", "SENT-rua-77");
        int recusado = mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andReturn().getResponse().getStatus();
        assertThat(recusado).isEqualTo(400);

        Map<String, Object> aceito = ApiDeTeste.pedidoDeCadastro("Consultoria Fictícia", "Pessoa Fictícia", email);
        aceito.put("logradouro", "SENT-rua-aceita-77");
        aceito.put("complemento", "SENT-compl-77");
        mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(aceito))).andExpect(status().isAccepted());
        semDados(saida, "SENT-doc-77", "SENT-zap-77", "SENT-cep", "SENT-rua-77", "SENT-rua-aceita-77", "SENT-compl-77",
                Documentos.semPontuacao((String) aceito.get("documento")));
    }

    @Test
    void jsonTruncadoOuComTipoErradoDo400NaoLogaOTexto(CapturedOutput saida) throws Exception {
        int truncado = mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content("{\"nome\":\"SENT-json-9f3a\",\"email\":"))
                .andReturn().getResponse().getStatus();
        assertThat(truncado).isEqualTo(400);

        // Texto onde se espera número: o Jackson cita o valor na própria mensagem.
        api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício", "diasAtualizacao", "SENT-tipo-9f3a"), 400);
        api.post("/alunos", treinador, Map.of("nome", "Aluno Fictício", "responsavelId", "SENT-uuid-9f3a"), 400);

        semDados(saida, "SENT-json-9f3a", "SENT-tipo-9f3a", "SENT-uuid-9f3a");
    }

    @Test
    void validacaoDeNegocioDo422LogaSoOStatusEOCodigo(CapturedOutput saida) throws Exception {
        String id = api.criarAluno(treinador, "Aluno Fictício Log").toString();
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", "Aluno Fictício Log");
        corpo.put("cpf", "SENT-cpf-9f3a");
        corpo.put("observacoes", "SENT-observacoes-9f3a");
        corpo.put("endereco", Map.of("cidade", "SENT-cidade-9f3a", "complemento", "SENT-complemento-9f3a", "uf", "SENT-uf-9f3a"));
        corpo.put("versao", api.get("/alunos/" + id, treinador, 200).path("versao").asLong());

        JsonNode erro = api.put("/alunos/" + id, treinador, corpo, 422);

        assertThat(erro.path("codigo").asString()).isEqualTo("ALUNO_INVALIDO");
        assertThat(saida.getAll()).as("a captura enxerga o log do tratador")
                .contains("Erro de negócio tratado: status=422 codigo=ALUNO_INVALIDO");
        semDados(saida, "SENT-cpf-9f3a", "SENT-observacoes-9f3a", "SENT-cidade-9f3a", "SENT-complemento-9f3a", "SENT-uf-9f3a");
    }

    @Test
    void cpfEmUsoDo409NaoLogaOCpf(CapturedOutput saida) throws Exception {
        String cpf = Documentos.cpf();
        api.post("/alunos", treinador, Map.of("nome", "Primeiro Aluno Fictício", "cpf", cpf), 200);

        JsonNode erro = api.post("/alunos", treinador, Map.of("nome", "Segundo Aluno Fictício", "cpf", cpf), 409);

        assertThat(erro.path("codigo").asString()).isEqualTo("ALUNO_CPF_EM_USO");
        semDados(saida, cpf, Documentos.semPontuacao(cpf));
    }

    @Test
    void observacaoDaMobilidadeLongaDemaisNoRascunhoENaPublicacaoNaoLogaOTexto(CapturedOutput saida) throws Exception {
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício Mobilidade");
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-mobilidade", treinador, Map.of("titulo", "Mobilidade fictícia"), 200);
        String id = plano.get("plano").get("id").asString();
        ApiDeTeste.MobilidadeDeTeste base = ApiDeTeste.mobilidade();
        Map<String, Object> item = Map.of("uid", base.itemUid(), "nome", "Gato e vaca", "prescricao", "10 repetições",
                "observacao", "SENT-mobilidade-9f3a" + "x".repeat(300));
        Map<String, Object> conteudo = Map.of("orientacoes", "SENT-orientacoes-9f3a", "secoes", List.of(
                Map.of("uid", base.secaoUid(), "titulo", "Alongamentos", "itens", List.of(item))));

        // Acima de 300 caracteres o rascunho já é recusado (400).
        long versaoDoPlano = plano.get("plano").get("versao").asLong();
        api.put("/planos-mobilidade/" + id + "/rascunho", treinador, ApiDeTeste.rascunho("Mobilidade fictícia", conteudo, versaoDoPlano), 400);

        // A publicação repete o limite (422), mas só com o texto longo já gravado: vai direto na linha do rascunho.
        JsonNode salvo = api.put("/planos-mobilidade/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Mobilidade fictícia", ApiDeTeste.mobilidade().conteudo(), versaoDoPlano), 200);
        banco.update("update plano_mobilidade set rascunho = ?::jsonb where id = ?::uuid", json.writeValueAsString(conteudo), id);
        JsonNode erro = api.post("/planos-mobilidade/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("PLANO_INVALIDO");
        assertThat(saida.getAll()).as("a captura enxerga o log do tratador")
                .contains("Erro de negócio tratado: status=422 codigo=PLANO_INVALIDO");

        semDados(saida, "SENT-mobilidade-9f3a", "SENT-orientacoes-9f3a");
    }

    @Test
    void nivelDosLoggersDoSpringWebERaizNuncaEDebugOuMenos() {
        ILoggerFactory fabrica = LoggerFactory.getILoggerFactory();
        assertThat(fabrica).isInstanceOf(LoggerContext.class);
        LoggerContext contexto = (LoggerContext) fabrica;
        List<String> abaixoDeInfo = new ArrayList<>();
        for (String nome : List.of(org.slf4j.Logger.ROOT_LOGGER_NAME, "org.springframework.web",
                "org.springframework.web.servlet.mvc.method.annotation.ExceptionHandlerExceptionResolver",
                "org.springframework.web.servlet.mvc.method.annotation.RequestResponseBodyMethodProcessor",
                "org.springframework.web.servlet.handler.HandlerMappingIntrospector")) {
            Level nivel = contexto.getLogger(nome).getEffectiveLevel();
            if (!nivel.isGreaterOrEqual(Level.INFO)) {
                abaixoDeInfo.add(nome + "=" + nivel);
            }
        }
        // Em DEBUG o Spring escreve o valor recusado (ex.: "rejected value"): o nível nunca desce de INFO.
        assertThat(abaixoDeInfo).isEmpty();
    }
}
