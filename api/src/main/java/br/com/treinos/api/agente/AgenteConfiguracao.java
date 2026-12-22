package br.com.treinos.api.agente;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Sem a chave ligada ou sem a chave de API, toda rota marcada com {@link ExigeAgente} responde 503. */
@Configuration
public class AgenteConfiguracao implements WebMvcConfigurer {

    private final AgenteDisponibilidade disponibilidade;

    public AgenteConfiguracao(AgenteDisponibilidade disponibilidade) {
        this.disponibilidade = disponibilidade;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!disponibilidade.disponivel() && handler instanceof HandlerMethod metodo
                        && AnnotatedElementUtils.hasAnnotation(metodo.getBeanType(), ExigeAgente.class)) {
                    throw new AgenteIndisponivelException();
                }
                return true;
            }
        });
    }
}
