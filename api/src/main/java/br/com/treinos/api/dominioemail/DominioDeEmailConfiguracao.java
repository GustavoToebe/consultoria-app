package br.com.treinos.api.dominioemail;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Fecha as rotas {@link ExigeDominioDeEmail} com a chave desligada. */
@Configuration
@EnableConfigurationProperties(DominioDeEmailProperties.class)
public class DominioDeEmailConfiguracao implements WebMvcConfigurer {

    private final DominioDeEmailProperties propriedades;

    public DominioDeEmailConfiguracao(DominioDeEmailProperties propriedades) {
        this.propriedades = propriedades;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!propriedades.habilitado() && handler instanceof HandlerMethod metodo
                        && AnnotatedElementUtils.hasAnnotation(metodo.getBeanType(), ExigeDominioDeEmail.class)) {
                    throw DominioDeEmailException.desligado();
                }
                return true;
            }
        });
    }
}
