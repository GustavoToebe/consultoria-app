package br.com.treinos.api.agente;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Controller do assistente de IA: só responde com {@code TREINOS_AGENTE_HABILITADO=true} e a chave do Claude configurada; senão 503
 * {@code AGENTE_INDISPONIVEL} em toda rota dele. Conferida por {@link AgenteConfiguracao}.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface ExigeAgente {
}
