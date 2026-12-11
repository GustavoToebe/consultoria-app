package br.com.treinos.api.contratos;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDFormContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;

/** Gera PDFs fictícios de contrato para os testes do {@link ImportadorPdfContrato}: linhas com fonte, tamanho e altura. */
final class PdfDeContratoDeTeste {

    static final PDType1Font NORMAL = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    static final PDType1Font NEGRITO = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);

    record Trecho(PDType1Font fonte, String texto) { }

    record Linha(float tamanho, float y, List<Trecho> trechos) { }

    private PdfDeContratoDeTeste() { }

    static Linha linha(float y, String texto) {
        return new Linha(11, y, List.of(new Trecho(NORMAL, texto)));
    }

    static Linha titulo(float y, String texto) {
        return new Linha(16, y, List.of(new Trecho(NEGRITO, texto)));
    }

    static Linha negrito(float y, String texto) {
        return new Linha(11, y, List.of(new Trecho(NEGRITO, texto)));
    }

    static Linha misto(float y, Trecho... trechos) {
        return new Linha(11, y, List.of(trechos));
    }

    static byte[] pdf(List<List<Linha>> paginas) throws IOException {
        return pdf(paginas, null);
    }

    /**
     * Um form XObject com {@code glifos} letras desenhado {@code vezes} vezes na mesma página: arquivo de poucos KB que, sem o
     * corte de glifos, faria o PDFBox guardar {@code glifos × vezes} posições na heap.
     */
    static byte[] formRepetido(int glifos, int vezes) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage pagina = new PDPage(PDRectangle.A4);
            doc.addPage(pagina);
            PDFormXObject form = new PDFormXObject(doc);
            form.setBBox(PDRectangle.A4);
            PDResources recursos = new PDResources();
            recursos.add(NORMAL);
            form.setResources(recursos);
            try (PDFormContentStream cs = new PDFormContentStream(form)) {
                cs.beginText();
                cs.setFont(NORMAL, 8);
                cs.newLineAtOffset(50, 700);
                cs.showText("a".repeat(glifos));
                cs.endText();
            }
            try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                for (int i = 0; i < vezes; i++) {
                    cs.drawForm(form);
                }
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    /** {@code senhaDoUsuario} vazia = só senha de dono (abre sem senha); nula = sem proteção. */
    static byte[] pdf(List<List<Linha>> paginas, String senhaDoUsuario) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            for (List<Linha> linhas : paginas) {
                PDPage pagina = new PDPage(PDRectangle.A4);
                doc.addPage(pagina);
                if (linhas.isEmpty()) {
                    continue;
                }
                try (PDPageContentStream cs = new PDPageContentStream(doc, pagina)) {
                    for (Linha l : linhas) {
                        cs.beginText();
                        cs.newLineAtOffset(50, l.y());
                        for (Trecho t : l.trechos()) {
                            cs.setFont(t.fonte(), l.tamanho());
                            cs.showText(t.texto());
                        }
                        cs.endText();
                    }
                }
            }
            if (senhaDoUsuario != null) {
                doc.protect(new StandardProtectionPolicy("dono-ficticio", senhaDoUsuario, new AccessPermission()));
            }
            doc.save(out);
            return out.toByteArray();
        }
    }
}
