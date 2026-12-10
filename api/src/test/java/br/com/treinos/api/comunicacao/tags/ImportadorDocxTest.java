package br.com.treinos.api.comunicacao.tags;

import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ImportadorDocxTest {

    @Test
    void importaDocxValidoComTitulosFormatacaoListasEQuebras() throws Exception {
        String xml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>
                    <w:p>
                      <w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/></w:pPr>
                      <w:r><w:t>Contrato de Consultoria</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:pPr><w:pStyle w:val="Ttulo2"/></w:pPr>
                      <w:r><w:t>Cláusula 1</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:r><w:rPr><w:b/></w:rPr><w:t>Negrito</w:t></w:r>
                      <w:r><w:t> </w:t></w:r>
                      <w:r><w:rPr><w:i/><w:u w:val="single"/></w:rPr><w:t>itálico sublinhado</w:t></w:r>
                      <w:r><w:br/></w:r>
                      <w:r><w:rPr><w:strike/></w:rPr><w:t>tachado</w:t></w:r>
                      <w:r><w:t> &lt;script&gt;alert(1)&lt;/script&gt;</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
                      <w:r><w:t>Item A</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
                      <w:r><w:t>Item B</w:t></w:r>
                    </w:p>
                  </w:body>
                </w:document>
                """;
        byte[] docx = criarZip(Map.of("word/document.xml", xml.getBytes(StandardCharsets.UTF_8)));

        ImportadorDocx.ResultadoDocx resultado = ImportadorDocx.importar("pasta/Contrato_Online_2026.docx", docx);

        assertThat(resultado.nomeSugerido()).isEqualTo("Contrato Online 2026");
        assertThat(resultado.html()).contains("<h1 data-align=\"center\">Contrato de Consultoria</h1>");
        assertThat(resultado.html()).contains("<h2>Cláusula 1</h2>");
        assertThat(resultado.html()).contains("<strong>Negrito</strong>");
        assertThat(resultado.html()).contains("<em><u>itálico sublinhado</u></em>");
        assertThat(resultado.html()).contains("<br><s>tachado</s>");
        assertThat(resultado.html()).contains("&lt;script&gt;alert(1)&lt;/script&gt;");
        assertThat(resultado.html()).doesNotContain("<script>");
        assertThat(resultado.html()).contains("<ul><li>Item A</li><li>Item B</li></ul>");
    }

    @Test
    void rejeitaXxeComCodigoDocxInvalidoSemEcoarArquivo() throws Exception {
        String xxeXml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body>
                </w:document>
                """;
        byte[] docx = criarZip(Map.of("word/document.xml", xxeXml.getBytes(StandardCharsets.UTF_8)));

        assertDocxInvalido("segredo_xxe_123.docx", docx);
    }

    @Test
    void rejeitaZipBombAcimaDe5MiBDescomprimidos() throws Exception {
        byte[] gigante = new byte[ImportadorDocx.MAX_BYTES_DESCOMPRIMIDOS + 1024];
        java.util.Arrays.fill(gigante, (byte) 'A');
        byte[] zipBomb = criarZip(Map.of("word/document.xml", gigante));

        assertThat(zipBomb.length).isLessThan(ImportadorDocx.MAX_BYTES_COMPRIMIDOS);
        assertDocxInvalido("bomba_secreta.docx", zipBomb);
    }

    @Test
    void rejeitaZipComMaisDe80Entradas() throws Exception {
        Map<String, byte[]> entradas = new LinkedHashMap<>();
        entradas.put("word/document.xml",
                "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:t>ok</w:t></w:r></w:p></w:body></w:document>"
                        .getBytes(StandardCharsets.UTF_8));
        for (int i = 0; i < ImportadorDocx.MAX_ENTRADAS_ZIP; i++) {
            entradas.put("extra/a" + i + ".txt", "x".getBytes(StandardCharsets.UTF_8));
        }
        byte[] zip = criarZip(entradas);

        assertDocxInvalido("muitas_entradas.docx", zip);
    }

    @Test
    void rejeitaBytesInvalidosNulosOuSemDocumentXml() throws Exception {
        assertDocxInvalido("nulo.docx", null);
        assertDocxInvalido("vazio.docx", new byte[0]);
        assertDocxInvalido("texto.docx", "nao eh um zip".getBytes(StandardCharsets.UTF_8));
        assertDocxInvalido("sem_doc.docx", criarZip(Map.of("outro.txt", "ola".getBytes(StandardCharsets.UTF_8))));

        byte[] grandeDemais = new byte[ImportadorDocx.MAX_BYTES_COMPRIMIDOS + 1];
        grandeDemais[0] = 'P';
        grandeDemais[1] = 'K';
        grandeDemais[2] = 0x03;
        grandeDemais[3] = 0x04;
        assertDocxInvalido("grande_demais.docx", grandeDemais);
    }

    private static void assertDocxInvalido(String nomeArquivo, byte[] bytes) {
        assertThatThrownBy(() -> ImportadorDocx.importar(nomeArquivo, bytes))
                .isInstanceOf(ValidacaoException.class)
                .satisfies(ex -> {
                    var v = (ValidacaoException) ex;
                    assertThat(v.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
                    assertThat(v.getCodigo()).isEqualTo(ImportadorDocx.CODIGO_ERRO);
                    assertThat(v.getMessage()).doesNotContain(nomeArquivo);
                });
    }

    private static byte[] criarZip(Map<String, byte[]> entradas) throws IOException {
        var baos = new ByteArrayOutputStream();
        try (var zos = new ZipOutputStream(baos)) {
            for (var e : entradas.entrySet()) {
                zos.putNextEntry(new ZipEntry(e.getKey()));
                zos.write(e.getValue());
                zos.closeEntry();
            }
        }
        return baos.toByteArray();
    }
}
