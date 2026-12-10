package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Todas as vagas de renderizar página de PDF estão ocupadas ({@link RenderizadorPdfContrato}): 503 {@code PDF_OCUPADO} com
 * {@code Retry-After: 1} ({@link TratadorDoPdfOcupado}); o app trata como "tente de novo".
 */
public class PdfOcupadoException extends ApiException {

    private static final long serialVersionUID = 1L;

    public PdfOcupadoException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "Muitas páginas sendo preparadas agora. Tente de novo em instantes.", "PDF_OCUPADO");
    }
}
