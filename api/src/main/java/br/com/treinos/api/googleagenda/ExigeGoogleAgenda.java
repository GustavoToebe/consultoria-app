package br.com.treinos.api.googleagenda;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Controller que só responde com {@code TREINOS_GOOGLE_AGENDA_HABILITADO=true}; desligado, 503
 * {@code GOOGLE_AGENDA_INDISPONIVEL}. Conferido por {@link GoogleAgendaConfiguracao}.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface ExigeGoogleAgenda {
}
