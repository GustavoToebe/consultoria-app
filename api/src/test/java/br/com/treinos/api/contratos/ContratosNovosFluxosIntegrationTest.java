package br.com.treinos.api.contratos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.Documentos;
import br.com.treinos.api.web.Fuso;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Novos fluxos de Contratos 2.0: importação {@code .docx}, HTML rico + {@code modalidadeSugerida}, novas tags
 * {@code #CONTEXTO.CAMPO#}, páginas PNG de PDF (equipe, aluno e público) e visão geral {@code GET /contratos}.
 */
@AutoConfigureMockMvc
class ContratosNovosFluxosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID aluno;
    private JsonNode loginDoAluno;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        aluno = UUID.fromString(api.post("/alunos", admin, Map.of(
                "nome", "Carla Contratos " + UUID.randomUUID().toString().substring(0, 6),
                "email", "carla." + UUID.randomUUID().toString().substring(0, 6) + "@teste.local",
                "telefone", "(11) 98888-7777",
                "cpf", Documentos.cpf()), 200).get("id").asString());
        loginDoAluno = api.convidarEEntrar(admin, aluno);
    }

    @Test
    void importarDocxESalvarModeloHtmlComModalidadeETagsNovas() throws Exception {
        String xml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>
                    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Contrato Padrão</w:t></w:r></w:p>
                    <w:p><w:r><w:t>Aluno #ALUNO.NOME#, e-mail #ALUNO.EMAIL#, fone #ALUNO.TELEFONE#.</w:t></w:r></w:p>
                  </w:body>
                </w:document>
                """;
        byte[] docx = zip(Map.of("word/document.xml", xml.getBytes(StandardCharsets.UTF_8)));

        MvcResult importado = mvc.perform(multipart(HttpMethod.POST, "/contratos/modelos/importar-docx")
                        .file(new MockMultipartFile("arquivo", "Meu_Contrato.docx",
                                "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docx))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn();
        JsonNode body = api.ler(importado);
        assertThat(body.get("nomeSugerido").asString()).isEqualTo("Meu Contrato");
        assertThat(body.get("html").asString()).contains("<h1>Contrato Padrão</h1>").contains("#ALUNO.EMAIL#");

        Map<String, Object> novoModelo = new LinkedHashMap<>();
        novoModelo.put("nome", "Modelo HTML " + UUID.randomUUID().toString().substring(0, 6));
        novoModelo.put("texto", body.get("html").asString()
                + "<script>alert(1)</script><scr<x>ipt>alert(2)</scr<x>ipt><i<x>mg src=x onerror=alert(3)>");
        novoModelo.put("modalidadeSugerida", "RECORRENTE");
        JsonNode criado = api.post("/contratos/modelos", admin, novoModelo, 201);
        assertThat(criado.get("modalidadeSugerida").asString()).isEqualTo("RECORRENTE");
        assertThat(criado.get("texto").asString())
                .doesNotContain("<script")
                .doesNotContain("</script>")
                .doesNotContain("<img")
                .contains("&gt;");

        // Modalidade inválida -> 422 CONTRATO_MODELO_INVALIDO
        novoModelo.put("nome", "Outro " + UUID.randomUUID().toString().substring(0, 6));
        novoModelo.put("modalidadeSugerida", "INVALIDA");
        assertThat(api.post("/contratos/modelos", admin, novoModelo, 422).get("codigo").asString())
                .isEqualTo("CONTRATO_MODELO_INVALIDO");
    }

    @Test
    void renderizaPaginasPdfParaEquipeAlunoEPublico() throws Exception {
        String cpfResp = Documentos.cpf();
        api.put("/alunos/" + aluno + "/responsavel-financeiro", admin,
                Map.of("nome", "Responsável Teste", "cpf", cpfResp), 200);

        byte[] pdf = gerarPdf(2);
        Map<String, Object> dados = new LinkedHashMap<>();
        dados.put("pedidoId", UUID.randomUUID().toString());
        dados.put("titulo", "PDF 2 páginas");
        dados.put("signatario", "ALUNO");
        JsonNode contratoAluno = api.ler(mvc.perform(multipart(HttpMethod.POST, "/alunos/" + aluno + "/contratos")
                        .file(new MockMultipartFile("arquivo", "c.pdf", "application/pdf", pdf))
                        .file(new MockMultipartFile("dados", "", "application/json", api.paraJson(dados).getBytes(StandardCharsets.UTF_8)))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isCreated()).andReturn());

        String id = contratoAluno.get("id").asString();
        assertThat(contratoAluno.get("paginasPdf").asInt()).isEqualTo(2);

        MvcResult pagEquipe = mvc.perform(get("/contratos/" + id + "/paginas/1")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andReturn();
        assertThat(pagEquipe.getResponse().getContentType()).isEqualTo(MediaType.IMAGE_PNG_VALUE);
        assertThat(pagEquipe.getResponse().getContentAsByteArray()).startsWith((byte) 0x89, (byte) 0x50, (byte) 0x4E, (byte) 0x47);

        MvcResult pagAluno = mvc.perform(get("/aluno/contratos/" + id + "/paginas/2")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginDoAluno)))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(pagAluno.getResponse().getContentType()).isEqualTo(MediaType.IMAGE_PNG_VALUE);

        mvc.perform(get("/contratos/" + id + "/paginas/3")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isNotFound());

        // Contrato do responsável: página pública
        Map<String, Object> dadosResp = new LinkedHashMap<>();
        dadosResp.put("pedidoId", UUID.randomUUID().toString());
        dadosResp.put("titulo", "PDF Responsável");
        dadosResp.put("signatario", "RESPONSAVEL");
        JsonNode contratoResp = api.ler(mvc.perform(multipart(HttpMethod.POST, "/alunos/" + aluno + "/contratos")
                        .file(new MockMultipartFile("arquivo", "r.pdf", "application/pdf", pdf))
                        .file(new MockMultipartFile("dados", "", "application/json", api.paraJson(dadosResp).getBytes(StandardCharsets.UTF_8)))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isCreated()).andReturn());
        String codigo = contratoResp.get("link").get("codigo").asString();

        JsonNode aberto = api.ler(mvc.perform(post("/publico/contratos/abrir")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(api.paraJson(Map.of("codigo", codigo, "cpf", cpfResp))))
                .andExpect(status().isOk()).andReturn());
        assertThat(aberto.get("paginasPdf").asInt()).isEqualTo(2);

        MvcResult pagPublica = mvc.perform(post("/publico/contratos/pagina")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(api.paraJson(Map.of("codigo", codigo, "cpf", cpfResp, "pagina", 1))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andReturn();
        assertThat(pagPublica.getResponse().getContentType()).isEqualTo(MediaType.IMAGE_PNG_VALUE);
    }

    @Test
    void uploadAceitaPdfAcimaDoLimiteOuSoComSenhaDeDonoSemVisualizacaoEmbutida() throws Exception {
        byte[] longo = gerarPdf(RenderizadorPdfContrato.MAX_PAGINAS + 1);
        JsonNode contratoLongo = enviarPdf(longo, "PDF longo");
        assertThat(semPaginas(contratoLongo)).isTrue();
        assertThat(contratoLongo.get("sha256").asString()).isEqualTo(TextoDoContrato.sha256(longo));
        mvc.perform(get("/contratos/" + contratoLongo.get("id").asString() + "/paginas/1")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isNotFound());

        JsonNode comSenha = enviarPdf(gerarPdfSoComSenhaDeDono(), "PDF com senha de dono");
        assertThat(semPaginas(comSenha)).isTrue();
        assertThat(api.ler(mvc.perform(get("/contratos/" + comSenha.get("id").asString() + "/paginas/1")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isUnprocessableEntity()).andReturn()).get("codigo").asString())
                .isEqualTo("CONTRATO_PDF_INVALIDO");

        // O aluno também baixa o arquivo inteiro, como antes.
        mvc.perform(get("/aluno/contratos/" + contratoLongo.get("id").asString() + "/arquivo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(loginDoAluno)))
                .andExpect(status().isOk());
    }

    @Test
    void semVagaParaRenderizarResponde503PdfOcupadoComRetryAfter() throws Exception {
        String id = enviarPdf(gerarPdf(1), "PDF ocupado").get("id").asString();
        RenderizadorPdfContrato.RENDERIZANDO.acquire(RenderizadorPdfContrato.VAGAS);
        try {
            MvcResult ocupado = mvc.perform(get("/contratos/" + id + "/paginas/1")
                            .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"))
                    .andReturn();
            assertThat(api.ler(ocupado).get("codigo").asString()).isEqualTo("PDF_OCUPADO");
        } finally {
            RenderizadorPdfContrato.RENDERIZANDO.release(RenderizadorPdfContrato.VAGAS);
        }
        mvc.perform(get("/contratos/" + id + "/paginas/1").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isOk());
    }

    @Test
    void visaoGeralDaConsultoriaFiltraIsolaEOrdenaPendentesPrimeiro() throws Exception {
        JsonNode modelo = api.post("/contratos/modelos", admin, Map.of(
                "nome", "Modelo Geral " + UUID.randomUUID().toString().substring(0, 6),
                "texto", "Contrato de #ALUNO.NOME# em #DATA.GERACAO#."), 201);
        JsonNode c1 = api.post("/alunos/" + aluno + "/contratos", admin,
                Map.of("pedidoId", UUID.randomUUID().toString(), "modeloId", modelo.get("id").asString(), "titulo", "Contrato Alpha"), 201);

        // Outra consultoria não aparece
        JsonNode outra = api.novoTreinador();
        JsonNode daOutra = api.get("/contratos", outra, 200);
        assertThat(daOutra.get("itens")).isEmpty();
        assertThat(daOutra.get("total").asLong()).isZero();

        JsonNode lista = api.get("/contratos?situacao=PENDENTE&busca=alpha", admin, 200);
        assertThat(lista.get("itens")).hasSize(1);
        assertThat(lista.get("itens").get(0).get("id").asString()).isEqualTo(c1.get("id").asString());
        assertThat(lista.get("itens").get(0).get("alunoNome").asString()).startsWith("Carla Contratos");

        // A página corta depois do filtro; a contagem por situação vale para a busca, sem o filtro de situação.
        JsonNode cancelado = api.post("/alunos/" + aluno + "/contratos", admin,
                Map.of("pedidoId", UUID.randomUUID().toString(), "modeloId", modelo.get("id").asString(), "titulo", "Contrato Gama"), 201);
        api.post("/contratos/" + cancelado.get("id").asString() + "/cancelar", admin,
                Map.of("motivo", "Gerado por engano", "versao", cancelado.get("versao").asLong()), 200);
        JsonNode segunda = api.get("/contratos?pagina=1&tamanho=1", admin, 200);
        assertThat(segunda.get("total").asLong()).isEqualTo(2);
        assertThat(segunda.get("itens")).hasSize(1);
        assertThat(segunda.get("itens").get(0).get("id").asString()).isEqualTo(cancelado.get("id").asString());
        assertThat(segunda.get("itens").get(0).get("apagadoEm").isNull()).isTrue();
        JsonNode assinados = api.get("/contratos?situacao=ASSINADO", admin, 200);
        assertThat(assinados.get("total").asLong()).isZero();
        assertThat(assinados.get("porSituacao").get("PENDENTE").asLong()).isEqualTo(1);
        assertThat(assinados.get("porSituacao").get("CANCELADO").asLong()).isEqualTo(1);
        assertThat(assinados.get("porSituacao").get("ASSINADO").asLong()).isZero();
        assertThat(api.get("/contratos?pagina=9", admin, 200).get("itens")).isEmpty();

        // Membro com trava "só os próprios alunos" vê apenas contratos dos seus alunos
        JsonNode perfilRestrito = api.post("/perfis", admin, Map.of(
                "nome", "Só Meus Contratos " + UUID.randomUUID().toString().substring(0, 6),
                "soAlunosProprios", true,
                "permissoes", java.util.List.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "CONTRATO_LER")), 200);
        String emailMembro = ApiDeTeste.emailUnico("membro-contratos");
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of(
                "nome", "Membro Restrito",
                "email", emailMembro,
                "perfilId", perfilRestrito.get("id").asString()), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null, Map.of(
                "codigo", convite.get("codigo").asString(),
                "senha", ApiDeTeste.SENHA), 200);
        String membroId = membro.get("usuario").get("id").asString();
        assertThat(api.get("/contratos", membro, 200).get("itens")).isEmpty();

        UUID alunoDoMembro = UUID.fromString(api.post("/alunos", admin, Map.of(
                "nome", "Aluno Do Membro " + UUID.randomUUID().toString().substring(0, 6),
                "cpf", Documentos.cpf(),
                "responsavelId", membroId), 200).get("id").asString());
        JsonNode c2 = api.post("/alunos/" + alunoDoMembro + "/contratos", admin,
                Map.of("pedidoId", UUID.randomUUID().toString(), "modeloId", modelo.get("id").asString(), "titulo", "Contrato Beta"), 201);
        JsonNode listaMembro = api.get("/contratos", membro, 200);
        assertThat(listaMembro.get("total").asLong()).isEqualTo(1);
        assertThat(listaMembro.get("itens").get(0).get("id").asString()).isEqualTo(c2.get("id").asString());
    }

    private JsonNode enviarPdf(byte[] pdf, String titulo) throws Exception {
        Map<String, Object> dados = new LinkedHashMap<>();
        dados.put("pedidoId", UUID.randomUUID().toString());
        dados.put("titulo", titulo);
        dados.put("signatario", "ALUNO");
        return api.ler(mvc.perform(multipart(HttpMethod.POST, "/alunos/" + aluno + "/contratos")
                        .file(new MockMultipartFile("arquivo", "c.pdf", "application/pdf", pdf))
                        .file(new MockMultipartFile("dados", "", "application/json", api.paraJson(dados).getBytes(StandardCharsets.UTF_8)))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin)))
                .andExpect(status().isCreated()).andReturn());
    }

    private static boolean semPaginas(JsonNode contrato) {
        return contrato.get("paginasPdf") == null || contrato.get("paginasPdf").isNull();
    }

    /** Senha de usuário vazia: abre sem pedir senha, mas continua cifrado (sem visualização embutida). */
    private static byte[] gerarPdfSoComSenhaDeDono() throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.addPage(new PDPage(PDRectangle.A4));
            doc.protect(new StandardProtectionPolicy("dono", "", new AccessPermission()));
            doc.save(out);
            return out.toByteArray();
        }
    }

    private static byte[] gerarPdf(int paginas) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            for (int i = 0; i < paginas; i++) {
                doc.addPage(new PDPage(PDRectangle.A4));
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    private static byte[] zip(Map<String, byte[]> entradas) throws IOException {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             ZipOutputStream zos = new ZipOutputStream(out)) {
            for (var e : entradas.entrySet()) {
                zos.putNextEntry(new ZipEntry(e.getKey()));
                zos.write(e.getValue());
                zos.closeEntry();
            }
            zos.finish();
            return out.toByteArray();
        }
    }
}
