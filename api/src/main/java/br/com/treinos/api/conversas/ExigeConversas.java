package br.com.treinos.api.conversas;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Controller que só responde com {@code TREINOS_WHATSAPP_CONVERSAS_HABILITADO=true}; desligado, 503
 * {@code WHATSAPP_CONVERSAS_INDISPONIVEL}. Conferido por {@link ConversasConfiguracao}.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface ExigeConversas {
}
