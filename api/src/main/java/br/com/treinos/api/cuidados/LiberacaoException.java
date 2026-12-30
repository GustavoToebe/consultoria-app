package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Recusas da liberação médica e do anexo dela; a mensagem nunca repete nada do arquivo. */
public class LiberacaoException extends ApiException {

    private static final long serialVersionUID = 1L;

    private LiberacaoException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static LiberacaoException limite() {
        return new LiberacaoException(HttpStatus.UNPROCESSABLE_CONTENT, "Este aluno chegou ao limite de liberações médicas cadastradas.",
                "LIBERACAO_LIMITE");
    }

    static LiberacaoException arquivoInvalido() {
        return new LiberacaoException(HttpStatus.UNPROCESSABLE_CONTENT, "Envie o anexo em PDF ou em foto JPEG, com até 10 MB.",
                "LIBERACAO_ARQUIVO_INVALIDO");
    }

    static LiberacaoException arquivoGrande() {
        return new LiberacaoException(HttpStatus.CONTENT_TOO_LARGE, "O arquivo passa de 10 MB.", "LIBERACAO_ARQUIVO_GRANDE");
    }

    static LiberacaoException arquivoIndisponivel() {
        return new LiberacaoException(HttpStatus.SERVICE_UNAVAILABLE, "Não foi possível guardar ou abrir o anexo agora.",
                "LIBERACAO_ARQUIVO_INDISPONIVEL");
    }
}
