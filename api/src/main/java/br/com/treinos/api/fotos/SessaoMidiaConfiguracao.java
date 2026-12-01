package br.com.treinos.api.fotos;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Liga as propriedades da mídia do treino (o bucket e a chave das fotos seguem em {@link FotosConfiguracao}). */
@Configuration
@EnableConfigurationProperties(SessaoMidiaProperties.class)
class SessaoMidiaConfiguracao {
}
