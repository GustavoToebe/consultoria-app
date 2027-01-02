package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** O provedor de IA falhou várias vezes seguidas e está em pausa: 503 {@code AGENTE_FORA_DO_AR}, sem reserva de crédito. */
public class AgenteForaDoArException extends ApiException {

    private static final long serialVersionUID = 1L;

    public AgenteForaDoArException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "O Over está fora do ar. As telas funcionam normalmente.", "AGENTE_FORA_DO_AR");
    }
}
