package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Todas as vagas de renderizar página de PDF ({@link RenderizadorPdfContrato}, {@code PDF_OCUPADO}) ou de ler o PDF do modelo
 * ({@link ImportadorPdfContrato}, {@code PDF_IMPORTACAO_OCUPADA}) estão ocupadas: 503 com
 * {@code Retry-After: 1} ({@link TratadorDoPdfOcupado}); o app trata como "tente de novo".
 */
public class PdfOcupadoException extends ApiException {

    private static final long serialVersionUID = 1L;

    public PdfOcupadoException() {
        this("Muitas páginas sendo preparadas agora. Tente de novo em instantes.", "PDF_OCUPADO");
    }

    /** Mesma resposta (503 + {@code Retry-After}) com a mensagem e o código de quem está ocupado (ex.: importar PDF do modelo). */
    public PdfOcupadoException(String mensagem, String codigo) {
        super(HttpStatus.SERVICE_UNAVAILABLE, mensagem, codigo);
    }
}
