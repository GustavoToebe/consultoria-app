package br.com.treinos.api.googleagenda;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas das rotas do Google Agenda; a mensagem é fixa e nunca repete código, state ou token. */
public class GoogleAgendaException extends ApiException {

    private static final long serialVersionUID = 1L;

    GoogleAgendaException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static GoogleAgendaException indisponivel() {
        return new GoogleAgendaException(HttpStatus.SERVICE_UNAVAILABLE, "Este recurso não está disponível no momento.",
                "GOOGLE_AGENDA_INDISPONIVEL");
    }
}
