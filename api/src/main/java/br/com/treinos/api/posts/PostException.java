package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas próprias do editor de posts; o que já tem exceção comum (404, conflito, validação) usa a dela. */
public class PostException extends ApiException {

    private static final long serialVersionUID = 1L;

    private PostException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static PostException imagensDemais(int teto) {
        return new PostException(HttpStatus.CONFLICT, "Este post já recebeu " + teto + " imagens. As que não estão em uso saem um dia "
                + "depois do envio, quando você salva.", "POST_IMAGENS_LIMITE");
    }

    static PostException imagensDaConsultoria(int teto) {
        return new PostException(HttpStatus.CONFLICT, "A consultoria já guarda " + teto + " imagens de posts. Apague um post antes.",
                "POST_IMAGENS_LIMITE");
    }

    static PostException iaRecusou() {
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, "A IA não escreve sobre prescrição, saúde ou alunos. Mude a ideia "
                + "do post. Nada foi cobrado.", "POST_IA_RECUSOU");
    }

    static PostException iaFalhou() {
        return new PostException(HttpStatus.BAD_GATEWAY, "A IA não conseguiu escrever agora. Nada foi cobrado.", "POST_IA_FALHOU");
    }
}
