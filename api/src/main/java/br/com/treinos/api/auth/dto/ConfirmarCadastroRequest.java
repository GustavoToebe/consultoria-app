package br.com.treinos.api.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Confirmação do cadastro: o código do link (no corpo, nunca no caminho) e a senha da conta. */
public record ConfirmarCadastroRequest(
        @NotBlank @Size(max = 200) String codigo,
        @NotBlank @Size(max = 200) String senha) {

    @Override
    public String toString() {
        return "ConfirmarCadastroRequest[***]";
    }
}
