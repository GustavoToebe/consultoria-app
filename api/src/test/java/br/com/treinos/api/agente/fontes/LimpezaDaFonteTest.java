package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.web.LimiteDeUploadFilter;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Regras puras da limpeza e da divisão em trechos, e o teto de envio da rota. Dados fictícios. */
class LimpezaDaFonteTest {

    private final LimpezaDaFonte limpeza = new LimpezaDaFonte(List.of("Clara Mendes", "Maria da Silva Souza", "João Peçanha", "Aluno Teste"));

    @Test
    void tiraNomeCompletoComOuSemAcentoEMarcaSoOPrimeiro() {
        Map<String, Integer> ocultado = new LinkedHashMap<>();
        String texto = limpeza.limpar("CLARA MENDES e Maria Souza treinam. Joao Pecanha também; " + Normalizer.normalize("João Peçanha",
                Normalizer.Form.NFD) + ".\nOmelete com clara de ovo para a Maria.", ocultado);
        assertThat(texto).doesNotContainIgnoringCase("mendes").doesNotContain("Souza", "Pecanha", "Peçanha")
                .contains("clara de ovo", "para a Maria");
        assertThat(ocultado).containsEntry("NOME_DE_ALUNO", 4);
        Set<String> aConferir = new TreeSet<>();
        limpeza.marcarPrimeirosNomes(texto, aConferir);
        assertThat(aConferir).containsExactly("Clara", "Maria");
    }

    @Test
    void faixaDeValoresEDeAnosNaoViraTelefone() {
        Map<String, Integer> ocultado = new LinkedHashMap<>();
        assertThat(limpeza.limpar("Dieta de 2000-2500 kcal, revisão 2024-2025. Fone (45) 99999-8888.", ocultado))
                .contains("2000–2500 kcal", "2024–2025").doesNotContain("99999");
        assertThat(ocultado).containsExactly(Map.entry("TELEFONE", 1));
    }

    @Test
    void marcaHormonioSemPegarJanelaAnabolica() {
        assertThat(LimpezaDaFonte.sobreHormonio("uso de testosterona")).isTrue();
        assertThat(LimpezaDaFonte.sobreHormonio("esteroides anabolizantes e hormonios")).isTrue();
        assertThat(LimpezaDaFonte.sobreHormonio("a janela anabolica e a resposta hormonal ao treino, insulina")).isFalse();
    }

    @Test
    void divideEmTrechosComTituloSemPassarDoMaximo() {
        String corpo = "Uma frase comum sobre volume de treino por semana. ".repeat(20);
        var trechos = LimpezaDaFonte.dividir(List.of(new LimpezaDaFonte.Parte(null, null,
                "Volume\n\n" + corpo + "\n\nDescanso\n\n" + "x ".repeat(4000))), true);
        assertThat(trechos).extracting(LimpezaDaFonte.Parte::titulo).startsWith("Volume", "Descanso");
        assertThat(trechos).allSatisfy(t -> assertThat(t.texto().length()).isLessThanOrEqualTo(LimpezaDaFonte.TRECHO_MAXIMO));
    }

    @Test
    void soAsRotasDeArquivoPassamDeUmMebibyte() throws Exception {
        LimiteDeUploadFilter filtro = new LimiteDeUploadFilter(JsonMapper.builder().build());
        for (var caso : Map.of("/agente/fontes", 200, "/agente/fontes/previsao", 200, "/agente/fontes/texto", 413).entrySet()) {
            MockHttpServletRequest pedido = new MockHttpServletRequest("POST", caso.getKey());
            pedido.setContentType("multipart/form-data; boundary=x");
            pedido.setContent(new byte[2 * 1024 * 1024]);
            MockHttpServletResponse resposta = new MockHttpServletResponse();
            filtro.doFilter(pedido, resposta, new MockFilterChain());
            assertThat(resposta.getStatus()).as(caso.getKey()).isEqualTo(caso.getValue());
        }
    }

    @Test
    void cadaFormatoViraTextoPorParteOuVaiAoProvedor() throws Exception {
        assertThat(LeitorDaFonte.ler("a.pdf", pdf(2, "Treino pagina")).partes()).extracting(LimpezaDaFonte.Parte::pagina)
                .containsExactly(1, 2);
        var word = LeitorDaFonte.ler("m.docx", docx("Descanso", "Descanso de 90 segundos."));
        assertThat(LimpezaDaFonte.dividir(word.partes(), true)).extracting(LimpezaDaFonte.Parte::titulo).containsExactly("Descanso");
        var planilha = LeitorDaFonte.ler("t.csv", "Exercicio;Series\nSupino;4\n".getBytes(StandardCharsets.UTF_8));
        assertThat(planilha.partes().getFirst().texto()).contains("Supino | 4");
        var escaneado = LeitorDaFonte.ler("e.pdf", pdf(6, null));
        assertThat(escaneado.tipo()).isEqualTo(AgenteFonte.Tipo.PDF_ESCANEADO);
        assertThat(LeitorDaFonte.lotes(escaneado.paraProvedor())).hasSize(2);
        assertThat(LeitorDaFonte.ler("f.png", png()).tipoDeMidia()).isEqualTo("image/jpeg");
        for (var caso : Map.of("a.pdf", "FONTE_ILEGIVEL", "a.exe", "FONTE_FORMATO_NAO_ACEITO").entrySet()) {
            byte[] bytes = (caso.getKey().endsWith("pdf") ? "%PDF-quebrado" : "MZ").getBytes(StandardCharsets.UTF_8);
            assertThatThrownBy(() -> LeitorDaFonte.ler(caso.getKey(), bytes)).hasFieldOrPropertyWithValue("codigo", caso.getValue());
        }
    }

    // ---------- arquivos fictícios, também usados pelo teste de integração ----------

    static byte[] png() throws Exception {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB), "png", saida);
        return saida.toByteArray();
    }

    static byte[] pdf(int paginas, String texto) throws Exception {
        try (PDDocument documento = new PDDocument()) {
            for (int i = 0; i < paginas; i++) {
                PDPage pagina = new PDPage();
                documento.addPage(pagina);
                if (texto != null) {
                    try (PDPageContentStream c = new PDPageContentStream(documento, pagina)) {
                        c.beginText();
                        c.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                        c.newLineAtOffset(50, 700);
                        c.showText(texto + " " + (i + 1));
                        c.endText();
                    }
                }
            }
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            documento.save(saida);
            return saida.toByteArray();
        }
    }

    static byte[] docx(String... paragrafos) throws Exception {
        StringBuilder xml = new StringBuilder("<w:document xmlns:w=\"urn:w\"><w:body>");
        for (String p : paragrafos) xml.append("<w:p><w:r><w:t>").append(p).append("</w:t></w:r></w:p>");
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(saida)) {
            zip.putNextEntry(new ZipEntry("word/document.xml"));
            zip.write(xml.append("</w:body></w:document>").toString().getBytes(StandardCharsets.UTF_8));
        }
        return saida.toByteArray();
    }
}
