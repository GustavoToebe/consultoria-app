package br.com.treinos.api.pagamentos;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * A rotina diária do push do pagamento atrasado ({@code TREINOS_PAGAMENTOS_AVISO_DE_ATRASO_AGENDADA}, padrão ligada; a regra
 * "Pagamento atrasado" em si é de cada consultoria, desligada por padrão): os testes a desligam e chamam
 * {@link AvisoDeCobrancaAtrasada#rodarNa} à mão.
 */
@ConfigurationProperties("treinos.pagamentos.aviso-de-atraso")
public record AvisoDeCobrancaAtrasadaProperties(Boolean agendada) {

    public AvisoDeCobrancaAtrasadaProperties {
        agendada = agendada == null || agendada;
    }
}
