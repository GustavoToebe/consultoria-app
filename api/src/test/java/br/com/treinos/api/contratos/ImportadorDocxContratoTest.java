package br.com.treinos.api.contratos;

import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Testes unitários do importador {@code .docx} de modelos de contrato, sem banco. */
class ImportadorDocxContratoTest {

    @Test
    void importaDocxComTitulosFormatacaoListasETags() throws Exception {
        String xml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>
                    <w:p>
                      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
                      <w:r><w:t>Contrato de Consultoria</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:r><w:t>Contratante: </w:t></w:r>
                      <w:r><w:rPr><w:b/></w:rPr><w:t>#ALUNO.NOME#</w:t></w:r>
                      <w:r><w:t> — </w:t></w:r>
                      <w:r><w:rPr><w:i/><w:u w:val="single"/></w:rPr><w:t>CPF #ALUNO.CPF#</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
                      <w:r><w:t>Cláusula 1</w:t><w:br/><w:t>Detalhe</w:t></w:r>
                    </w:p>
                    <w:p>
                      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
                      <w:r><w:rPr><w:strike/></w:rPr><w:t>Cláusula antiga</w:t></w:r>
                    </w:p>
                  </w:body>
                </w:document>
                """;
        byte[] docx = zip(Map.of("word/document.xml", xml.getBytes(StandardCharsets.UTF_8)));

        ImportarDocxResponse res = ImportadorDocxContrato.importar("Contrato_Consultoria_2026.docx", docx);

        assertThat(res.nomeSugerido()).isEqualTo("Contrato Consultoria 2026");
        assertThat(res.html())
                .contains("<h1>Contrato de Consultoria</h1>")
                .contains("<p>Contratante: <strong>#ALUNO.NOME#</strong> — <em><u>CPF #ALUNO.CPF#</u></em></p>")
                .contains("<ul><li>Cláusula 1<br>Detalhe</li><li><s>Cláusula antiga</s></li></ul>");
    }

    @Test
    void rejeitaBytesInvalidosSemEcoarNomeNemConteudo() {
        byte[] invalido = "conteudo-sigiloso-nao-zip".getBytes(StandardCharsets.UTF_8);

        assertThatThrownBy(() -> ImportadorDocxContrato.importar("arquivo-sigiloso.docx", invalido))
                .isInstanceOf(ValidacaoException.class)
                .satisfies(e -> {
                    ValidacaoException v = (ValidacaoException) e;
                    assertThat(v.getCodigo()).isEqualTo("DOCX_INVALIDO");
                    assertThat(v.getMessage()).doesNotContain("arquivo-sigiloso").doesNotContain("conteudo-sigiloso");
                });
    }

    @Test
    void bloqueiaXxeNoDocumentXml() throws Exception {
        String xxe = """
                <?xml version="1.0" encoding="UTF-8"?>
                <!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body>
                </w:document>
                """;
        byte[] docx = zip(Map.of("word/document.xml", xxe.getBytes(StandardCharsets.UTF_8)));

        assertThatThrownBy(() -> ImportadorDocxContrato.importar("xxe.docx", docx))
                .isInstanceOf(ValidacaoException.class)
                .extracting("codigo")
                .isEqualTo("DOCX_INVALIDO");
    }

    @Test
    void bloqueiaZipBombEExcessoDeEntradas() throws Exception {
        // 6 MiB descomprimidos (comprime para poucos KB)
        byte[] grande = "A".repeat(ImportadorDocxContrato.MAX_DESCOMPRIMIDO_BYTES + 1024).getBytes(StandardCharsets.UTF_8);
        byte[] bomb = zip(Map.of("word/document.xml", grande));

        assertThatThrownBy(() -> ImportadorDocxContrato.importar("bomb.docx", bomb))
                .isInstanceOf(ValidacaoException.class)
                .extracting("codigo")
                .isEqualTo("DOCX_INVALIDO");

        Map<String, byte[]> muitas = new LinkedHashMap<>();
        for (int i = 0; i < ImportadorDocxContrato.MAX_ENTRADAS + 1; i++) {
            muitas.put("item-" + i + ".txt", "x".getBytes(StandardCharsets.UTF_8));
        }
        byte[] excessoEntradas = zip(muitas);

        assertThatThrownBy(() -> ImportadorDocxContrato.importar("muitas.docx", excessoEntradas))
                .isInstanceOf(ValidacaoException.class)
                .extracting("codigo")
                .isEqualTo("DOCX_INVALIDO");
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
