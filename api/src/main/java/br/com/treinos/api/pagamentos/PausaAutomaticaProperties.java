package br.com.treinos.api.pagamentos;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * A rotina diária da pausa automática por atraso ({@code TREINOS_PAGAMENTOS_PAUSA_AUTOMATICA_AGENDADA}, padrão ligada; a opção
 * em si é de cada consultoria, desligada por padrão): os testes a desligam e chamam {@link PausaAutomaticaDeAcesso#rodarNa} à mão.
 */
@ConfigurationProperties("treinos.pagamentos.pausa-automatica")
public record PausaAutomaticaProperties(Boolean agendada) {

    public PausaAutomaticaProperties {
        agendada = agendada == null || agendada;
    }
}
