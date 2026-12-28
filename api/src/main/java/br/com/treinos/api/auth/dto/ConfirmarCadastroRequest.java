package br.com.treinos.api.auth.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Confirmação do cadastro: o código do link (no corpo, nunca no caminho), a senha da conta e o aceite do termo de uso e do aviso
 * de privacidade, com a versão lida ({@code GET /publico/termos}). O aceite é obrigatório: ausente, nulo ou {@code false} é 400.
 */
public record ConfirmarCadastroRequest(
        @NotBlank @Size(max = 200) String codigo,
        @NotBlank @Size(max = 200) String senha,
        @NotNull(message = ConfirmarCadastroRequest.FALTA_ACEITE)
        @AssertTrue(message = ConfirmarCadastroRequest.FALTA_ACEITE) Boolean aceitouTermos,
        @NotBlank @Size(max = 40) String versaoTermos) {

    static final String FALTA_ACEITE = "Marque que você leu e aceita o Termo de uso e a Política de privacidade.";

    @Override
    public String toString() {
        return "ConfirmarCadastroRequest[***]";
    }
}
