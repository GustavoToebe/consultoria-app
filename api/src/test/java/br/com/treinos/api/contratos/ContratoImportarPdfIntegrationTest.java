package br.com.treinos.api.contratos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.linha;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.pdf;
import static br.com.treinos.api.contratos.PdfDeContratoDeTeste.titulo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

/**
 * {@code POST /contratos/modelos/importar-pdf}: mesmo corpo, permissão e resposta do Word; nada é gravado (a lista de
 * modelos da consultoria não muda), PDF sem texto e grande demais dão 422 com código próprio, sem permissão dá 403.
 */
@AutoConfigureMockMvc
class ContratoImportarPdfIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/contratos/modelos/importar-pdf";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private MvcResult enviar(JsonNode login, byte[] arquivo, int esperado) throws Exception {
        MvcResult r = mvc.perform(multipart(HttpMethod.POST, ROTA)
                        .file(new MockMultipartFile("arquivo", "Contrato_Fictício.pdf", "application/pdf", arquivo))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(esperado);
        return r;
    }

    @Test
    void trazParagrafosETituloSemCabecalhoRepetidoENaoGravaNada() throws Exception {
        int modelosAntes = api.get("/contratos/modelos", admin, 200).size();
        String cabecalho = "Consultoria Fictícia - contrato padrão";
        byte[] arquivo = pdf(List.of(
                List.of(linha(800, cabecalho), titulo(770, "CONTRATO DE CONSULTORIA"),
                        linha(740, "A contratada presta serviços de consultoria esportiva on-line ao aluno"),
                        linha(726, "#ALUNO.NOME# conforme este contrato."),
                        linha(40, "1")),
                List.of(linha(800, cabecalho), linha(760, "Segunda página do contrato."), linha(40, "2"))));

        MvcResult r = mvc.perform(multipart(HttpMethod.POST, ROTA)
                        .file(new MockMultipartFile("arquivo", "Contrato_Fictício.pdf", "application/pdf", arquivo))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        JsonNode corpo = api.ler(r);
        assertThat(corpo.get("nomeSugerido").asString()).isEqualTo("Contrato Fictício");
        assertThat(corpo.get("html").asString())
                .isEqualTo("<h2>CONTRATO DE CONSULTORIA</h2><p>A contratada presta serviços de consultoria esportiva on-line ao aluno "
                        + "#ALUNO.NOME# conforme este contrato.</p>"
                        + "<p>Segunda página do contrato.</p>");
        // Isolamento de uma rota sem estado: nada entra no banco da consultoria (nem o arquivo, nem um modelo).
        assertThat(api.get("/contratos/modelos", admin, 200).size()).isEqualTo(modelosAntes);
    }

    @Test
    void pdfSemTextoEArquivoAcimaDoLimiteDao422ComCodigoProprio() throws Exception {
        JsonNode semTexto = api.ler(enviar(admin, pdf(List.of(List.of())), 422));
        assertThat(semTexto.get("codigo").asString()).isEqualTo("PDF_SEM_TEXTO");
        assertThat(semTexto.get("message").asString()).startsWith("Este PDF é uma imagem");

        byte[] grande = new byte[ImportadorPdfContrato.MAX_BYTES + 1];
        Arrays.fill(grande, (byte) ' ');
        System.arraycopy("%PDF-".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1), 0, grande, 0, 5);
        JsonNode acima = api.ler(enviar(admin, grande, 422));
        assertThat(acima.get("codigo").asString()).isEqualTo("PDF_INVALIDO");

        JsonNode protegido = api.ler(enviar(admin, pdf(List.of(List.of(linha(760, "Texto."))), "senha-ficticia"), 422));
        assertThat(protegido.get("codigo").asString()).isEqualTo("PDF_PROTEGIDO");
    }

    @Test
    void semVagaResponde503ComRetryAfterEPassarDoBaldeDoUsuarioResponde429() throws Exception {
        byte[] arquivo = pdf(List.of(List.of(linha(760, "Texto do contrato."))));
        ImportadorPdfContrato.LENDO.acquire(ImportadorPdfContrato.VAGAS);
        try {
            MvcResult ocupado = enviar(admin, arquivo, 503);
            assertThat(ocupado.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isEqualTo("1");
            assertThat(api.ler(ocupado).get("codigo").asString()).isEqualTo("PDF_IMPORTACAO_OCUPADA");
        } finally {
            ImportadorPdfContrato.LENDO.release(ImportadorPdfContrato.VAGAS);
        }
        // Balde próprio de 30 por usuário por hora (Word e PDF juntos): a chamada acima já contou.
        for (int i = 0; i < 29; i++) {
            enviar(admin, new byte[]{1}, 422);
        }
        enviar(admin, new byte[]{1}, 429);
    }

    @Test
    void semContratoAlterarOuAlunoRecebem403() throws Exception {
        byte[] arquivo = pdf(List.of(List.of(linha(760, "Texto do contrato."))));
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil Só Leitura " + UUID.randomUUID(),
                "permissoes", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "CONTRATO_LER")), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro Fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode soLeitura = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        enviar(soLeitura, arquivo, 403);

        UUID aluno = api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
        enviar(api.convidarEEntrar(admin, aluno), arquivo, 403);
    }
}
