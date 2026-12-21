package br.com.treinos.api.conta;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Rota fechada durante o teste grátis ({@link PlanoDaConsultoria#emTeste}): 403 {@code RECURSO_FORA_DO_TESTE} antes do controller,
 * então nada é gravado, lido de arquivo nem mandado a provedor de IA. Como o {@link ExigeFuncionalidade}, só barra POST, PUT e
 * PATCH: leitura e exclusão (remover a logo, descartar) seguem livres. Conferida por {@link FuncionalidadeInterceptor}.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.METHOD})
public @interface IndisponivelNoTeste {
}
