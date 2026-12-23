package br.com.treinos.api.dominioemail;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Controller que só responde com o domínio próprio ligado; desligado, 503 {@code DOMINIO_DE_EMAIL_INDISPONIVEL}. */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface ExigeDominioDeEmail {
}
