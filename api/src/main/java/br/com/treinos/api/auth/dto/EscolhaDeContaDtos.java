package br.com.treinos.api.auth.dto;

import br.com.treinos.api.auth.AuthService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/**
 * "Entrar como" (V146): a senha ou o código do e-mail bateu em mais de uma conta. {@code POST /auth/login} e
 * {@code POST /auth/otp/verificar} respondem {@code {"escolha": {"token", "contas": [{usuarioId, papel, consultoriaNome,
 * consultoriaLogoUrl}]}}} sem sessão; {@code POST /auth/login/escolher} abre a sessão da conta escolhida.
 */
public final class EscolhaDeContaDtos {

    private EscolhaDeContaDtos() { }

    public record EscolhaResponse(AuthService.Escolha escolha) {
        @Override
        public String toString() {
            return "EscolhaResponse[***]";
        }
    }

    /**
     * {@code codigoMfa}: só quando a conta escolhida tem a verificação em duas etapas (401 {@code MFA_NECESSARIO} pede). {@code novaSenha}:
     * só no primeiro acesso com a senha provisória (401 {@code TROCA_DE_SENHA_NECESSARIA} pede). Os dois não gastam o token.
     */
    public record EscolherRequest(@NotBlank @Size(max = 200) String token, @NotNull UUID usuarioId, @Size(max = 64) String codigoMfa,
                                  @Size(max = 200) String novaSenha) {
        @Override
        public String toString() {
            return "EscolherRequest[***]";
        }
    }
}
