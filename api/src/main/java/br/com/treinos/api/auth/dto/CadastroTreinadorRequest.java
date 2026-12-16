package br.com.treinos.api.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Pedido de cadastro de treinador: sem senha, que só é definida na confirmação pelo link do e-mail. Do {@code whatsapp} em diante,
 * os dados de cobrança do teste grátis (contrato 6.8 estendido): todos obrigatórios menos {@code complemento} (decisão do Gustavo, 15/12:
 * o nome completo ou a razão social de cobrança também é obrigatório; o {@code nome} segue sendo o contato principal). Os tamanhos são os da Central: o que passa aqui ela aceita.
 * Formato de WhatsApp, CEP, UF e CPF/CNPJ conforme o tipo: {@link CobrancaDoCadastroValida}. Nada disso vai a log nem a {@code toString}.
 */
@CobrancaDoCadastroValida
public record CadastroTreinadorRequest(
        @NotBlank @Size(max = 120) String nomeConsultoria,
        @NotBlank @Size(max = 120) String nome,
        @NotBlank @Email @Size(max = 200) String email,
        /** Token do Turnstile (uso único); só é exigido com a verificação humana ligada. */
        @Size(max = 2048) String turnstileToken,
        @NotBlank(message = "Informe o WhatsApp.") @Size(max = 30, message = "Use no máximo 30 caracteres.") String whatsapp,
        @NotBlank(message = "Escolha pessoa física ou jurídica.")
        @Pattern(regexp = "PF|PJ", message = "Escolha pessoa física ou jurídica.") String tipoPessoa,
        @NotBlank(message = "Informe o CPF ou o CNPJ.") @Size(max = 20, message = "Use no máximo 20 caracteres.") String documento,
        @NotBlank(message = "Informe o nome ou a razão social.") @Size(max = 200, message = "Use no máximo 200 caracteres.") String nomeCobranca,
        @NotBlank(message = "Informe o CEP.") @Size(max = 9, message = "Use no máximo 9 caracteres.") String cep,
        @NotBlank(message = "Informe a rua.") @Size(max = 200, message = "Use no máximo 200 caracteres.") String logradouro,
        @NotBlank(message = "Informe o número.") @Size(max = 20, message = "Use no máximo 20 caracteres.") String numero,
        @Size(max = 100, message = "Use no máximo 100 caracteres.") String complemento,
        @NotBlank(message = "Informe o bairro.") @Size(max = 100, message = "Use no máximo 100 caracteres.") String bairro,
        @NotBlank(message = "Informe a cidade.") @Size(max = 100, message = "Use no máximo 100 caracteres.") String cidade,
        @NotBlank(message = "Informe a UF.") @Size(max = 2, message = "Use a sigla do estado.") String uf)
        implements CobrancaDoCadastroValida.Campos {

    /** Sem dado pessoal: o record mostraria e-mail, CPF/CNPJ, WhatsApp e endereço. */
    @Override
    public String toString() {
        return "CadastroTreinadorRequest[***]";
    }
}
