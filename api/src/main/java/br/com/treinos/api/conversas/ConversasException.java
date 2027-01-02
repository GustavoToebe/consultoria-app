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

    static ConversasException desconectado() {
        return new ConversasException(HttpStatus.CONFLICT, "O WhatsApp que recebeu esta conversa não está conectado.",
                "WHATSAPP_DESCONECTADO");
    }

    static ConversasException suspensa() {
        return new ConversasException(HttpStatus.CONFLICT, "A conta da consultoria está suspensa: os envios pelo app estão parados.",
                "WHATSAPP_CONSULTORIA_SUSPENSA");
    }

    static ConversasException foraDaJanela() {
        return new ConversasException(HttpStatus.CONFLICT, "Passaram 24 horas da última mensagem da pessoa. Continue pelo celular.",
                "WHATSAPP_FORA_DA_JANELA");
    }

    static ConversasException semTelefone() {
        return new ConversasException(HttpStatus.UNPROCESSABLE_CONTENT, "O WhatsApp não informou o telefone deste contato. "
                + "Responda pelo celular.", "WHATSAPP_SEM_TELEFONE");
    }

    static ConversasException envioRepetido() {
        return new ConversasException(HttpStatus.CONFLICT, "Este envio já foi usado em outra conversa.", "WHATSAPP_ENVIO_REPETIDO");
    }

    static ConversasException numeroEmUso() {
        return new ConversasException(HttpStatus.CONFLICT, "Este número já está conectado.", "WHATSAPP_NUMERO_EM_USO");
    }
}
