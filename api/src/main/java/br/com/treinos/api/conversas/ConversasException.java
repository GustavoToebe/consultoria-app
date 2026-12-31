package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas das rotas das conversas; a mensagem é fixa e nunca repete token, telefone, texto nem de quem é um número. */
public class ConversasException extends ApiException {

    private static final long serialVersionUID = 1L;

    private ConversasException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static ConversasException indisponivel() {
        return new ConversasException(HttpStatus.SERVICE_UNAVAILABLE, "Este recurso não está disponível no momento.",
                "WHATSAPP_CONVERSAS_INDISPONIVEL");
    }

    static ConversasException conexaoManualDesligada() {
        return new ConversasException(HttpStatus.FORBIDDEN, "A conexão com token não está liberada.",
                "WHATSAPP_CONEXAO_MANUAL_DESLIGADA");
    }

    static ConversasException recusada() {
        return new ConversasException(HttpStatus.UNPROCESSABLE_CONTENT,
                "A Meta não confirmou este número nesta conta. Confira o número, a conta e o token e tente de novo.",
                "WHATSAPP_CONEXAO_RECUSADA");
    }

    static ConversasException numeroEmUso() {
        return new ConversasException(HttpStatus.CONFLICT, "Este número já está conectado.", "WHATSAPP_NUMERO_EM_USO");
    }
}
