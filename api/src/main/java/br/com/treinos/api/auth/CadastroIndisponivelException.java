package br.com.treinos.api.auth;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Cadastro aberto, mas sem envio de e-mail de verdade: sem o link de confirmação ninguém conseguiria terminar o cadastro. */
public class CadastroIndisponivelException extends ApiException {

    public CadastroIndisponivelException() {
        super(HttpStatus.SERVICE_UNAVAILABLE, "O cadastro está indisponível no momento. Tente de novo mais tarde.", "CADASTRO_INDISPONIVEL");
    }
}
