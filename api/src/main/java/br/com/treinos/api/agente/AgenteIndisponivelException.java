package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Assistente desligado ou sem chave de API: 503 {@code AGENTE_INDISPONIVEL}, mensagem fixa. */
public class AgenteIndisponivelException extends ApiException {

    private static final long serialVersionUID = 1L;

    public AgenteIndisponivelException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "O assistente não está disponível no momento.", "AGENTE_INDISPONIVEL");
    }
}
