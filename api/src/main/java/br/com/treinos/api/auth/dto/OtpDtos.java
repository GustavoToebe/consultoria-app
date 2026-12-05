package br.com.treinos.api.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Contratos do código de 6 dígitos do aluno por e-mail (login sem senha, criar senha). Nada aqui aparece em log. */
public final class OtpDtos {

    private OtpDtos() { }

    /** Corpo fixo do pedido de código de quem já está logado (criar senha, excluir conta): {@code {"aceito":true}}, enviado ou não. */
    public record Aceito(boolean aceito) {
        public static final Aceito SIM = new Aceito(true);
    }

    /** {@code turnstileToken}: token do Turnstile (uso único); só é exigido com a verificação humana ligada. */
    public record SolicitarRequest(@NotBlank @Email @Size(max = 254) String email, @Size(max = 2048) String turnstileToken) {
        @Override
        public String toString() {
            return "SolicitarRequest[***]";
        }
    }

    /** {@code codigo}: os 6 dígitos (espaços são ignorados); o que não confere dá o mesmo 401, sem dizer o motivo. */
    public record VerificarRequest(@NotBlank @Email @Size(max = 254) String email, @NotBlank @Size(max = 20) String codigo) {
        @Override
        public String toString() {
            return "VerificarRequest[***]";
        }
    }

    /** Criar a primeira senha de quem entra só com código: o código recebido no e-mail e a senha nova ({@code RegrasSenha}). */
    public record CriarSenhaRequest(@NotBlank @Size(max = 20) String codigo, @NotBlank @Size(max = 200) String senhaNova) {
        @Override
        public String toString() {
            return "CriarSenhaRequest[***]";
        }
    }
}
