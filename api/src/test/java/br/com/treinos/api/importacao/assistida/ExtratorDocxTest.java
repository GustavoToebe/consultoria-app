package br.com.treinos.api.importacao.assistida;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ExtratorDocxTest {

    private byte[] criarDocxFicticio(String xmlDocumento) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            zos.putNextEntry(new ZipEntry("word/document.xml"));
            zos.write(xmlDocumento.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }
        return baos.toByteArray();
    }

    @Test
    void extraiParagrafosETabelasDoDocxNativamente() throws IOException {
        String xml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                    <w:body>
                        <w:p><w:r><w:t>Aluno: Rafael Moreira</w:t></w:r></w:p>
                        <w:p><w:r><w:t>Treino A - Peito e Tríceps</w:t></w:r></w:p>
                        <w:tbl>
                            <w:tr>
                                <w:tc><w:p><w:r><w:t>Supino Reto</w:t></w:r></w:p></w:tc>
                                <w:tc><w:p><w:r><w:t>4x8-10</w:t></w:r></w:p></w:tc>
                            </w:tr>
                        </w:tbl>
                    </w:body>
                </w:document>
                """;

        byte[] bytes = criarDocxFicticio(xml);
        ResultadoExtracao res = ExtratorDocx.extrair("documento.docx", bytes);

        assertThat(res.formato()).isEqualTo("DOCX");
        assertThat(res.textoCompleto()).contains("Aluno: Rafael Moreira");
        assertThat(res.textoCompleto()).contains("Treino A - Peito e Tríceps");
        assertThat(res.textoCompleto()).contains("Supino Reto | 4x8-10");
        assertThat(res.blocos()).hasSize(3);
    }

    @Test
    void entradaEnormeAntesDoDocumentoERecusada() throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            zos.putNextEntry(new ZipEntry("word/media/grande.bin"));
            byte[] zeros = new byte[1024 * 1024];
            for (int i = 0; i < 65; i++) zos.write(zeros);
            zos.closeEntry();
            zos.putNextEntry(new ZipEntry("word/document.xml"));
            zos.write("<w:document xmlns:w=\"urn:w\"/>".getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }

        assertThatThrownBy(() -> ExtratorDocx.extrair("grande.docx", baos.toByteArray()))
                .isInstanceOf(ExtracaoRecusadaException.class)
                .extracting(e -> ((ExtracaoRecusadaException) e).codigo())
                .isEqualTo("DOCX_COMPACTADO_DEMAIS");
    }

    @Test
    void quebraDeLinhaSeparaETabulacaoViraEspaco() throws IOException {
        String xml = """
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                    <w:body>
                        <w:p>
                            <w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr>
                            <w:r><w:t>Gato-camelo</w:t><w:tab/><w:t>2x10</w:t><w:br/><w:t>Rotação 3x8</w:t><w:cr/><w:t>Ponte 2x12</w:t></w:r>
                        </w:p>
                        <w:tbl>
                            <w:tr>
                                <w:tc><w:p><w:r><w:t>Supino</w:t><w:br/><w:t>Inclinado</w:t></w:r></w:p></w:tc>
                                <w:tc><w:p><w:r><w:t>3x12</w:t></w:r></w:p></w:tc>
                            </w:tr>
                        </w:tbl>
                    </w:body>
                </w:document>
                """;

        ResultadoExtracao res = ExtratorDocx.extrair("quebras.docx", criarDocxFicticio(xml));

        assertThat(res.textoCompleto().lines().filter(l -> !l.isEmpty()))
                .containsExactly("Gato-camelo 2x10", "Rotação 3x8", "Ponte 2x12", "Supino Inclinado | 3x12");
    }

    @Test
    void textoAcimaDoTetoEhCortadoEMarcadoComoParcial() throws IOException {
        String paragrafo = "<w:p><w:r><w:t>" + "a".repeat(300_000) + "</w:t></w:r></w:p>";
        String xml = "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"
                + paragrafo.repeat(3) + "</w:body></w:document>";

        ResultadoExtracao res = ExtratorDocx.extrair("longo.docx", criarDocxFicticio(xml));

        assertThat(res.textoCompleto().length()).isLessThanOrEqualTo(ExtratorPdf.CARACTERES_MAXIMOS + 1);
        assertThat(res.blocos()).hasSize(2);
        assertThat(res.metadados()).containsEntry("cobertura", "PARCIAL");
    }

    @Test
    void extraiMultiplosParagrafosNaMesmaCelulaSemColarPalavras() throws IOException {
        String xml = """
                <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                    <w:body>
                        <w:tbl>
                            <w:tr>
                                <w:tc>
                                    <w:p><w:r><w:t>Supino</w:t></w:r></w:p>
                                    <w:p><w:r><w:t>Inclinado</w:t></w:r></w:p>
                                </w:tc>
                                <w:tc><w:p><w:r><w:t>3x12</w:t></w:r></w:p></w:tc>
                            </w:tr>
                        </w:tbl>
                    </w:body>
                </w:document>
                """;

        ResultadoExtracao res = ExtratorDocx.extrair("celulas.docx", criarDocxFicticio(xml));

        assertThat(res.textoCompleto()).contains("Supino Inclinado | 3x12");
        assertThat(res.metadados()).containsEntry("cobertura", "COMPLETA");
    }
}
