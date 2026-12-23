package br.com.treinos.api.dominioemail;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/** Falha da funcionalidade ou do provedor: a chave desligada (503) e o provedor fora (502). Mensagem fixa. */
public class DominioDeEmailException extends ApiException {

    private DominioDeEmailException(HttpStatus status, String mensagem, String codigo) {
        super(status, mensagem, codigo);
    }

    static DominioDeEmailException desligado() {
        return new DominioDeEmailException(HttpStatus.SERVICE_UNAVAILABLE, "Este recurso não está disponível no momento.",
                "DOMINIO_DE_EMAIL_INDISPONIVEL");
    }

    static DominioDeEmailException provedorFora() {
        return new DominioDeEmailException(HttpStatus.BAD_GATEWAY,
                "Não foi possível falar com o provedor de e-mail. Tente de novo mais tarde.", "PROVEDOR_DE_EMAIL_INDISPONIVEL");
    }
}
