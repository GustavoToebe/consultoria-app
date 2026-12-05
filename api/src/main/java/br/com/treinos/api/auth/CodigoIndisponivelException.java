package br.com.treinos.api.auth;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Sem envio de e-mail de verdade o código do aluno (criar senha, excluir conta) não chega: a rota responde 503 em vez de fingir. */
public class CodigoIndisponivelException extends ApiException {

    public CodigoIndisponivelException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "O envio do código por e-mail não está disponível agora.", "CODIGO_INDISPONIVEL");
    }
}
