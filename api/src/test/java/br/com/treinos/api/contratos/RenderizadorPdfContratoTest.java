package br.com.treinos.api.contratos;

import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Testes unitários do renderizador de páginas PDF (PDFBox 3.0.4), sem banco. */
class RenderizadorPdfContratoTest {

    private final RenderizadorPdfContrato renderizador = new RenderizadorPdfContrato();

    @Test
    void contaPaginasERenderizaPngValido() throws Exception {
        byte[] pdf = gerarPdf(2, PDRectangle.A4);

        assertThat(renderizador.contarPaginasOuNulo(pdf)).isEqualTo(2);
        byte[] png1 = renderizador.renderizarPagina(pdf, 1);
        byte[] png2 = renderizador.renderizarPagina(pdf, 2);

        // Assinatura PNG: 89 50 4E 47
        assertThat(png1).startsWith((byte) 0x89, (byte) 0x50, (byte) 0x4E, (byte) 0x47);
        assertThat(png2).startsWith((byte) 0x89, (byte) 0x50, (byte) 0x4E, (byte) 0x47);

        BufferedImage img = ImageIO.read(new ByteArrayInputStream(png1));
        assertThat(img).isNotNull();
        assertThat(img.getWidth()).isGreaterThan(100);
        assertThat((long) img.getWidth() * img.getHeight()).isLessThanOrEqualTo(RenderizadorPdfContrato.MAX_AREA_PIXELS);
    }

    @Test
    void paginaForaDoIntervaloResponde404() throws Exception {
        byte[] pdf = gerarPdf(2, PDRectangle.A4);

        assertThatThrownBy(() -> renderizador.renderizarPagina(pdf, 0))
                .isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> renderizador.renderizarPagina(pdf, 3))
                .isInstanceOf(NaoEncontradoException.class);
    }

    @Test
    void pdfCorrompidoComSenhaOuAcimaDoLimiteFicaSemVisualizacaoSemErro5xx() throws Exception {
        byte[] corrompido = "%PDF-1.4\ncorrompido".getBytes(StandardCharsets.UTF_8);
        byte[] comSenha = gerarPdfCriptografado("usuario");
        byte[] soSenhaDeDono = gerarPdfCriptografado("");
        byte[] paginasDemais = gerarPdf(RenderizadorPdfContrato.MAX_PAGINAS + 1, PDRectangle.A4);

        for (byte[] pdf : new byte[][]{corrompido, comSenha, soSenhaDeDono, paginasDemais}) {
            assertThat(renderizador.contarPaginasOuNulo(pdf)).isNull();
        }
        assertThat(renderizador.contarPaginasOuNulo(gerarPdf(RenderizadorPdfContrato.MAX_PAGINAS, PDRectangle.A4)))
                .isEqualTo(RenderizadorPdfContrato.MAX_PAGINAS);

        for (byte[] pdf : new byte[][]{corrompido, comSenha, soSenhaDeDono}) {
            assertThatThrownBy(() -> renderizador.renderizarPagina(pdf, 1))
                    .isInstanceOf(ValidacaoException.class)
                    .extracting("codigo")
                    .isEqualTo("CONTRATO_PDF_INVALIDO");
        }
        assertThatThrownBy(() -> renderizador.renderizarPagina(paginasDemais, 1)).isInstanceOf(NaoEncontradoException.class);
        assertThatThrownBy(() -> renderizador.renderizarPagina(paginasDemais, RenderizadorPdfContrato.MAX_PAGINAS + 1))
                .isInstanceOf(NaoEncontradoException.class);
        assertThat(RenderizadorPdfContrato.RENDERIZANDO.availablePermits()).isEqualTo(RenderizadorPdfContrato.VAGAS);
    }

    @Test
    void semVagaResponde503PdfOcupadoEDevolveAsVagas() throws Exception {
        byte[] pdf = gerarPdf(1, PDRectangle.A4);
        RenderizadorPdfContrato.RENDERIZANDO.acquire(RenderizadorPdfContrato.VAGAS);
        try {
            assertThatThrownBy(() -> renderizador.renderizarPagina(pdf, 1))
                    .isInstanceOfSatisfying(PdfOcupadoException.class, e -> {
                        assertThat(e.getCodigo()).isEqualTo("PDF_OCUPADO");
                        assertThat(e.getStatus().value()).isEqualTo(503);
                    });
        } finally {
            RenderizadorPdfContrato.RENDERIZANDO.release(RenderizadorPdfContrato.VAGAS);
        }

        // Duas renderizações ao mesmo tempo cabem; depois delas as vagas voltam todas.
        try (ExecutorService pool = Executors.newFixedThreadPool(RenderizadorPdfContrato.VAGAS)) {
            List<Future<byte[]>> pngs = new ArrayList<>();
            for (int i = 0; i < RenderizadorPdfContrato.VAGAS; i++) {
                pngs.add(pool.submit(() -> renderizador.renderizarPagina(pdf, 1)));
            }
            for (Future<byte[]> png : pngs) {
                assertThat(png.get(30, TimeUnit.SECONDS)).startsWith((byte) 0x89, (byte) 0x50, (byte) 0x4E, (byte) 0x47);
            }
        }
        assertThat(RenderizadorPdfContrato.RENDERIZANDO.availablePermits()).isEqualTo(RenderizadorPdfContrato.VAGAS);
    }

    @Test
    void reduzDpiParaPaginaGiganteRespeitandoAreaMaxima() throws Exception {
        PDRectangle gigante = new PDRectangle(5000f, 5000f);
        float dpi = RenderizadorPdfContrato.calcularDpiSeguro(gigante);
        assertThat(dpi).isLessThan(RenderizadorPdfContrato.DPI_PADRAO);

        byte[] pdf = gerarPdf(1, gigante);
        byte[] png = renderizador.renderizarPagina(pdf, 1);
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(png));
        assertThat((long) img.getWidth() * img.getHeight()).isLessThanOrEqualTo(RenderizadorPdfContrato.MAX_AREA_PIXELS);
    }

    private static byte[] gerarPdf(int paginas, PDRectangle tamanho) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            for (int i = 0; i < paginas; i++) {
                doc.addPage(new PDPage(tamanho));
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    /** Senha de usuário vazia = só senha de dono (o PDF abre sem pedir senha, mas continua cifrado). */
    private static byte[] gerarPdfCriptografado(String senhaDeUsuario) throws IOException {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.addPage(new PDPage(PDRectangle.A4));
            StandardProtectionPolicy policy = new StandardProtectionPolicy("dono", senhaDeUsuario, new AccessPermission());
            policy.setEncryptionKeyLength(128);
            doc.protect(policy);
            doc.save(out);
            return out.toByteArray();
        }
    }
}
