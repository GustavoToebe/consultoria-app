package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** O provedor de IA falhou (rede, tempo, 429, 5xx ou recusa): 503 {@code AGENTE_PROVEDOR_INDISPONIVEL}, mensagem fixa, 0 créditos. */
public class AgenteProvedorIndisponivelException extends ApiException {

    private static final long serialVersionUID = 1L;

    public AgenteProvedorIndisponivelException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "O assistente não conseguiu responder agora. Tente de novo em instantes.",
                "AGENTE_PROVEDOR_INDISPONIVEL");
    }
}
