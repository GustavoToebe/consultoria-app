package br.com.treinos.api.googleagenda;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Com {@link GoogleAgendaProperties#habilitado()} falso, todo controller {@link ExigeGoogleAgenda} responde 503. */
@Configuration
@EnableConfigurationProperties({GoogleAgendaProperties.class, GoogleAgendaOutrasProperties.class})
public class GoogleAgendaConfiguracao implements WebMvcConfigurer {

    private final GoogleAgendaProperties propriedades;

    public GoogleAgendaConfiguracao(GoogleAgendaProperties propriedades) {
        this.propriedades = propriedades;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!propriedades.habilitado() && handler instanceof HandlerMethod metodo
                        && AnnotatedElementUtils.hasAnnotation(metodo.getBeanType(), ExigeGoogleAgenda.class)) {
                    throw GoogleAgendaException.indisponivel();
                }
                return true;
            }
        });
    }
}
