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
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, "A IA não escreve dose, prescrição individual, hormônios "
                + "ou alunos. Mude a ideia do post. Nada foi cobrado.", "POST_IA_RECUSOU");
    }

    static PostException ajusteRecusado() {
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, "O Over não ajusta texto com dose, prescrição individual, "
                + "hormônios, promessa de resultado ou história de aluno. Nada foi cobrado.", "POST_IA_RECUSOU");
    }

    static PostException iaFalhou() {
        return new PostException(HttpStatus.BAD_GATEWAY, "A IA não conseguiu escrever agora. Nada foi cobrado.", "POST_IA_FALHOU");
    }

    /** A mensagem do andamento da geração, que termina depois da resposta. */
    static String mensagemDaIa(String codigo) {
        return ("POST_IA_RECUSOU".equals(codigo) ? iaRecusou() : iaFalhou()).getMessage();
    }

    static PostException nomeDaLogo(String mensagem) {
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, "LOGO_NOME_INVALIDO");
    }

    static PostException papelDeParede() {
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, "Escolha o estilo e o aparelho.", "PAPEL_INVALIDO");
    }

    static PostException video() {
        return new PostException(HttpStatus.UNPROCESSABLE_CONTENT, "Escolha o estilo do vídeo.", "VIDEO_SEM_ESTILO");
    }

    static PostException semRevisao() {
        return new PostException(HttpStatus.CONFLICT, "Confira o texto que a IA escreveu antes de baixar.", "POST_SEM_REVISAO");
    }

    static PostException numeroSemFonte() {
        return new PostException(HttpStatus.CONFLICT, "Há número sem fonte no texto da IA. Edite ou tire antes de continuar.",
                "POST_NUMERO_SEM_FONTE");
    }
}
