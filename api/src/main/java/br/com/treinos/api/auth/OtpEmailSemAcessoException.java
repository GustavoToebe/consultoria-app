package br.com.treinos.api.auth;

import br.com.plataforma.comum.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Pedido de código de entrada para e-mail que não tem acesso de aluno liberado (decisão de 05/12: avisar na hora). Uma resposta só para
 * e-mail inexistente, aluno inativo, acesso desativado, anonimizado e conta da equipe; a mensagem é texto fixo (o app antigo a mostra) e
 * nunca leva o e-mail.
 */
public class OtpEmailSemAcessoException extends ApiException {

    public OtpEmailSemAcessoException() {
        super(HttpStatus.NOT_FOUND, "Não encontramos acesso liberado para este e-mail. Confira com seu treinador o e-mail cadastrado.",
                "OTP_EMAIL_SEM_ACESSO");
    }
}
