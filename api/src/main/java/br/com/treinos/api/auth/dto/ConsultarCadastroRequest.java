package br.com.treinos.api.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** O código do link do cadastro (no corpo, nunca no caminho), para a tela mostrar de quem é o pedido. */
public record ConsultarCadastroRequest(@NotBlank @Size(max = 200) String codigo) {

    @Override
    public String toString() {
        return "ConsultarCadastroRequest[***]";
    }
}
