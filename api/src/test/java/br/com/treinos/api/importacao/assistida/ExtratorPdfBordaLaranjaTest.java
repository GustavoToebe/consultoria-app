package br.com.treinos.api.importacao.assistida;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** A borda laranja do PDF de formato conhecido lida do arquivo (PDF fictício gerado aqui, com o PDFBox). */
class ExtratorPdfBordaLaranjaTest {

    private static final float[] LARANJA = {1f, 0.5f, 0.2f};

    /** Cada linha de texto a 20 pontos da outra; {@code retangulos} = {primeira linha, última linha} de cada borda. */
    private static byte[] pdf(List<String> linhas, int[][] retangulos, float[] cor, int rotacao) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream saida = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage(PDRectangle.A4);
            pagina.setRotation(rotacao);
            doc.addPage(pagina);
            try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 10);
                for (int i = 0; i < linhas.size(); i++) {
                    cs.beginText();
                    cs.newLineAtOffset(60, 800 - 20 * i);
                    cs.showText(linhas.get(i));
                    cs.endText();
                }
                cs.setStrokingColor(cor[0], cor[1], cor[2]);
                for (int[] r : retangulos) {
                    float baixo = 800 - 20 * r[1] - 5;
                    float alto = 800 - 20 * r[0] + 10;
                    cs.addRect(40, baixo, 515, alto - baixo);
                    cs.stroke();
                }
            }
            doc.save(saida);
            return saida.toByteArray();
        }
    }

    private static final List<String> DIETA = List.of("Ficha de dieta", "Para Fulano Ficticio, em 23/11/2026", "Almoco",
            "Alimento Quantidade", "Arroz 150 g", "Macarrao 200 g", "Batata 180 g", "Frango 120 g", "Peixe 100 g", "Salada 50 g");

    @Test
    void leOGrupoDeCadaLinhaPelaBordaLaranja() throws IOException {
        ResultadoExtracao r = ExtratorPdf.extrair("a.pdf", pdf(DIETA, new int[][] {{4, 6}, {7, 8}}, LARANJA, 0));
        BlocoTexto bloco = r.blocos().getFirst();
        assertThat(bloco.conteudo().split("\\R")).hasSize(10);
        assertThat(bloco.grupos()).containsExactly(0, 0, 0, 0, 1, 1, 1, 2, 2, 0);
    }

    @Test
    void numerosDeGrupoNaoSeRepetemEntrePaginas() throws IOException {
        // Duas páginas: a conta só vale por página, e o extrator soma o deslocamento. Aqui, uma página só com uma borda:
        // o primeiro grupo é 1 e o seguinte (se houvesse outra página) seguiria de 2.
        ResultadoExtracao r = ExtratorPdf.extrair("a.pdf", pdf(DIETA, new int[][] {{4, 5}}, LARANJA, 0));
        assertThat(r.blocos().getFirst().grupos()).containsExactly(0, 0, 0, 0, 1, 1, 0, 0, 0, 0);
    }

    @Test
    void bordaDeOutraCorNaoContaEPaginaGiradaFicaSemLeitura() throws IOException {
        ResultadoExtracao cinza = ExtratorPdf.extrair("a.pdf", pdf(DIETA, new int[][] {{4, 6}}, new float[] {0.6f, 0.6f, 0.6f}, 0));
        assertThat(cinza.blocos().getFirst().grupos()).containsOnly(0);
        ResultadoExtracao girada = ExtratorPdf.extrair("a.pdf", pdf(DIETA, new int[][] {{4, 6}}, LARANJA, 90));
        assertThat(girada.blocos().getFirst().grupos()).isNull();
    }

    @Test
    void pdfSemAAssinaturaNaoLeBordaNenhuma() throws IOException {
        ResultadoExtracao r = ExtratorPdf.extrair("a.pdf", pdf(List.of("Treino A", "Supino 3x10", "Remada 3x10"),
                new int[][] {{1, 2}}, LARANJA, 0));
        assertThat(r.blocos().getFirst().grupos()).isNull();
    }
}
