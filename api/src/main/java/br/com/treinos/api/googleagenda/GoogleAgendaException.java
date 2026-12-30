package br.com.treinos.api.googleagenda;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Recusas das rotas do Google Agenda; a mensagem é fixa e nunca repete código, state ou token. {@code codigoDeSuporte}: o
 * código curto do registro no servidor, que sai em {@code fieldErrors} para a tela oferecer "Copiar código".
 */
public class GoogleAgendaException extends ApiException {

    private static final long serialVersionUID = 1L;

    private final String codigoDeSuporte;

    GoogleAgendaException(HttpStatus status, String mensagem, String codigo) {
        this(status, mensagem, codigo, null);
    }

    GoogleAgendaException(HttpStatus status, String mensagem, String codigo, String codigoDeSuporte) {
        super(status, mensagem, codigo);
        this.codigoDeSuporte = codigoDeSuporte;
    }

    public String getCodigoDeSuporte() {
        return codigoDeSuporte;
    }

    static GoogleAgendaException indisponivel() {
        return new GoogleAgendaException(HttpStatus.SERVICE_UNAVAILABLE, "Este recurso não está disponível no momento.",
                "GOOGLE_AGENDA_INDISPONIVEL");
    }
}
