package br.com.treinos.api.conta;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Assinatura pelo app no fim do teste (contrato 6.7 da Central). Preço, limites e recursos vêm sempre da Central, como
 * vieram: nada de valor escrito aqui. O documento (CPF/CNPJ) nunca vai a log, auditoria nem mensagem: por isso os
 * {@code toString} que o omitem.
 */
public final class AssinaturaDto {

    private AssinaturaDto() { }

    /** Um plano assinável. {@code baseAnual}, {@code limiteAlunos} e {@code limiteEquipe} nulos = sem preço anual / sem limite. */
    public record PlanoAssinavel(String codigo, String nome, BigDecimal baseMensal, BigDecimal baseAnual,
                                 BigDecimal valorPorAluno, Integer limiteAlunos, Integer limiteEquipe,
                                 List<String> funcionalidades) { }

    /** Corpo de {@code POST /minha-conta/assinatura}; a instância vem da sessão. {@code periodicidade} passa como veio (a Central recusa o que não assina). */
    public record AssinarRequest(@NotBlank @Size(max = 40) String planoCodigo,
                                 @NotBlank @Size(max = 20) String periodicidade,
                                 @Size(max = 30) String documento,
                                 @NotNull @AssertTrue(message = "Aceite os termos para assinar.") Boolean aceiteTermos) {
        @Override
        public String toString() {
            return "AssinarRequest[planoCodigo=" + planoCodigo + ", periodicidade=" + periodicidade + ", aceiteTermos=" + aceiteTermos + "]";
        }
    }

    /** O que vai à Central: {@code termosVersao} é a versão vigente dos termos do app, nunca a do cliente. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PedidoDeAssinatura(String planoCodigo, String periodicidade, String documento, String termosVersao) {
        @Override
        public String toString() {
            return "PedidoDeAssinatura[planoCodigo=" + planoCodigo + ", periodicidade=" + periodicidade + ", termosVersao=" + termosVersao + "]";
        }
    }

    /** A primeira cobrança da assinatura; o pagamento segue pelas rotas de cobrança da Minha conta. */
    public record AssinaturaResposta(UUID cobrancaId, BigDecimal valor, LocalDate vencimento, String descricao) { }
}
