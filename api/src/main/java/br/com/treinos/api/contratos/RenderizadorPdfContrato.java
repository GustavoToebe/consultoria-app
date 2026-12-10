package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Renderiza páginas de PDF de contrato em PNG para leitura embutida no app, usando Apache PDFBox 3.0.4 em memória (nunca grava em
 * disco nem loga dados do documento). O upload não passa por aqui: aceita qualquer PDF; só a visualização embutida se limita a
 * {@value #MAX_PAGINAS} páginas, sem senha e legível ({@link #contarPaginasOuNulo} nulo = sem visualização). Ajusta o DPI caso uma
 * página tenha dimensões anômalas para manter a imagem dentro de {@value #MAX_AREA_PIXELS} pixels, e no máximo {@value #VAGAS} páginas
 * renderizam ao mesmo tempo na API inteira (sem vaga em {@value #ESPERA_SEGUNDOS} s, 503 {@code PDF_OCUPADO} + {@code Retry-After}).
 */
@Component
public class RenderizadorPdfContrato {

    static final int MAX_PAGINAS = 40;
    static final float DPI_PADRAO = 144f;
    private static final float DPI_MINIMO = 36f;
    static final long MAX_AREA_PIXELS = 16_000_000L;
    static final int VAGAS = 2;
    static final long ESPERA_SEGUNDOS = 2;
    /** Uma página renderizada ocupa dezenas de MB de heap: o teto protege a API de todas as consultorias. */
    static final Semaphore RENDERIZANDO = new Semaphore(VAGAS);

    /** Páginas para a visualização embutida; {@code null} = sem visualização (ilegível, com senha ou acima de {@value #MAX_PAGINAS}). */
    public Integer contarPaginasOuNulo(byte[] pdf) {
        if (pdf == null || pdf.length == 0) {
            return null;
        }
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            if (doc.isEncrypted()) {
                return null;
            }
            int paginas = doc.getNumberOfPages();
            return paginas >= 1 && paginas <= MAX_PAGINAS ? paginas : null;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    /** Renderiza uma página (base 1) em PNG; página fora do intervalo responde 404, PDF sem visualização 422. */
    public byte[] renderizarPagina(byte[] pdf, int pagina) {
        if (pagina < 1 || pagina > MAX_PAGINAS) {
            throw paginaNaoEncontrada();
        }
        if (pdf == null || pdf.length == 0) {
            throw pdfInvalido();
        }
        try {
            if (!RENDERIZANDO.tryAcquire(ESPERA_SEGUNDOS, TimeUnit.SECONDS)) {
                throw new PdfOcupadoException();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PdfOcupadoException();
        }
        try {
            return renderizar(pdf, pagina);
        } finally {
            RENDERIZANDO.release();
        }
    }

    private static byte[] renderizar(byte[] pdf, int pagina) {
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            if (doc.isEncrypted()) {
                throw pdfInvalido();
            }
            int total = doc.getNumberOfPages();
            if (total < 1 || total > MAX_PAGINAS || pagina > total) {
                throw paginaNaoEncontrada();
            }
            PDRectangle box = doc.getPage(pagina - 1).getCropBox();
            float dpi = calcularDpiSeguro(box);
            PDFRenderer renderer = new PDFRenderer(doc);
            renderer.setSubsamplingAllowed(true);
            BufferedImage imagem = renderer.renderImageWithDPI(pagina - 1, dpi);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(imagem, "png", out)) {
                throw pdfInvalido();
            }
            return out.toByteArray();
        } catch (NaoEncontradoException | ValidacaoException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw pdfInvalido();
        }
    }

    static float calcularDpiSeguro(PDRectangle box) {
        if (box == null || box.getWidth() <= 0 || box.getHeight() <= 0) {
            return DPI_PADRAO;
        }
        double larguraPolegadas = box.getWidth() / 72.0;
        double alturaPolegadas = box.getHeight() / 72.0;
        double areaEmDpiPadrao = (larguraPolegadas * DPI_PADRAO) * (alturaPolegadas * DPI_PADRAO);
        if (areaEmDpiPadrao <= MAX_AREA_PIXELS) {
            return DPI_PADRAO;
        }
        double fator = Math.sqrt(MAX_AREA_PIXELS / areaEmDpiPadrao);
        return (float) Math.max(DPI_MINIMO, Math.floor(DPI_PADRAO * fator));
    }

    private static ValidacaoException pdfInvalido() {
        return new ValidacaoException("Não foi possível ler o PDF enviado.", "CONTRATO_PDF_INVALIDO",
                List.of(new ApiError.FieldError("arquivo", "Envie um PDF válido, sem senha e com até " + MAX_PAGINAS + " páginas.")));
    }

    private static NaoEncontradoException paginaNaoEncontrada() {
        return new NaoEncontradoException("Página do contrato não encontrada.");
    }
}
