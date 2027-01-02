package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas da mídia das conversas; a mensagem é fixa e nunca repete nome, tipo recebido ou endereço. */
public class MidiaException extends ApiException {

    private static final long serialVersionUID = 1L;

    private MidiaException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static MidiaException indisponivel() {
        return new MidiaException(HttpStatus.SERVICE_UNAVAILABLE, "O envio de arquivos não está disponível no momento.",
                "WHATSAPP_MIDIA_INDISPONIVEL");
    }

    static MidiaException naoChegou() {
        return new MidiaException(HttpStatus.CONFLICT, "O arquivo ainda não chegou. Envie de novo.", "WHATSAPP_MIDIA_NAO_CHEGOU");
    }

    static MidiaException ocupada() {
        return new MidiaException(HttpStatus.SERVICE_UNAVAILABLE, "Há arquivos sendo enviados agora. Tente de novo em instantes.",
                "WHATSAPP_MIDIA_OCUPADA");
    }

    static MidiaException muitasEsperando() {
        return new MidiaException(HttpStatus.CONFLICT, "Há muitos arquivos seus esperando envio. Espere terminarem.",
                "WHATSAPP_MIDIA_MUITAS_ESPERANDO");
    }

    static MidiaException invalida() {
        return new MidiaException(HttpStatus.UNPROCESSABLE_CONTENT, "O arquivo não é do tipo informado ou está estragado.",
                "WHATSAPP_MIDIA_INVALIDA");
    }
}
