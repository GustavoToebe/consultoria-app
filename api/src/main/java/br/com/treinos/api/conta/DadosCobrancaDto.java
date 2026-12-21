package br.com.treinos.api.conta;

import br.com.treinos.api.auth.dto.CobrancaDoCadastroValida;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Contratos de {@code PUT /minha-conta/dados-cobranca} (modal bloqueante de dados faltantes para consultorias em teste).
 * Reutiliza exatamente as mesmas validações e tamanhos do cadastro de treinador ({@link CobrancaDoCadastroValida}).
 * Dados pessoais nunca vão a log nem a {@code toString}.
 */
public final class DadosCobrancaDto {

    private DadosCobrancaDto() { }

    @CobrancaDoCadastroValida
    public record DadosCobrancaRequest(
            @NotBlank(message = "Escolha pessoa física ou jurídica.")
            @Pattern(regexp = "PF|PJ", message = "Escolha pessoa física ou jurídica.") String tipoPessoa,
            @NotBlank(message = "Informe o CPF ou o CNPJ.") @Size(max = 20, message = "Use no máximo 20 caracteres.") String documento,
            @NotBlank(message = "Informe o nome ou a razão social.") @Size(max = 200, message = "Use no máximo 200 caracteres.") String nomeCobranca,
            @NotBlank(message = "Informe o WhatsApp.") @Size(max = 30, message = "Use no máximo 30 caracteres.") String whatsapp,
            @NotBlank(message = "Informe o CEP.") @Size(max = 9, message = "Use no máximo 9 caracteres.") String cep,
            @NotBlank(message = "Informe a rua.") @Size(max = 200, message = "Use no máximo 200 caracteres.") String logradouro,
            @NotBlank(message = "Informe o número.") @Size(max = 20, message = "Use no máximo 20 caracteres.") String numero,
            @Size(max = 100, message = "Use no máximo 100 caracteres.") String complemento,
            @NotBlank(message = "Informe o bairro.") @Size(max = 100, message = "Use no máximo 100 caracteres.") String bairro,
            @NotBlank(message = "Informe a cidade.") @Size(max = 100, message = "Use no máximo 100 caracteres.") String cidade,
            @NotBlank(message = "Informe a UF.") @Size(max = 2, message = "Use a sigla do estado.") String uf)
            implements CobrancaDoCadastroValida.Campos {

        @Override
        public String toString() {
            return "DadosCobrancaRequest[***]";
        }
    }

    /** Corpo normalizado enviado à Central ({@code PUT /integracao/v1/produtos/{produto}/instancias/{idExterno}/dados-cobranca}). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DadosCobrancaEnvio(
            String tipoPessoa,
            String documento,
            String nomeCobranca,
            String whatsapp,
            String cep,
            String logradouro,
            String numero,
            String complemento,
            String bairro,
            String cidade,
            String uf) {

        @Override
        public String toString() {
            return "DadosCobrancaEnvio[***]";
        }
    }
}
