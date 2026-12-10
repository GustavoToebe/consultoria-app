package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.Instant;

/** O 503 {@code PDF_OCUPADO} das rotas de página de PDF com {@code Retry-After}, no mesmo corpo de erro do {@code TratadorDoApp}. */
@RestControllerAdvice(basePackages = "br.com.treinos.api.contratos")
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TratadorDoPdfOcupado {

    private static final Logger log = LoggerFactory.getLogger(TratadorDoPdfOcupado.class);

    @ExceptionHandler(PdfOcupadoException.class)
    public ResponseEntity<ApiError> pdfOcupado(PdfOcupadoException ex, HttpServletRequest request) {
        log.warn("Erro de negócio tratado: status={} codigo={}", ex.getStatus().value(), ex.getCodigo());
        return ResponseEntity.status(ex.getStatus())
                .header(HttpHeaders.RETRY_AFTER, "1")
                .body(new ApiError(Instant.now(), ex.getStatus().value(), ex.getStatus().name(), ex.getMessage(), ex.getCodigo(),
                        request.getRequestURI(), MDC.get(RequestIdFilter.MDC_KEY), null));
    }
}
