package br.com.treinos.api.conversas;

import br.com.treinos.api.whatsapp.WhatsAppProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Com as conversas desligadas, toda rota de um controller {@link ExigeConversas} responde 503. */
@Configuration
@EnableConfigurationProperties(ConversasProperties.class)
public class ConversasConfiguracao implements WebMvcConfigurer {

    private final ConversasProperties propriedades;

    public ConversasConfiguracao(ConversasProperties propriedades, WhatsAppProperties aplicativoDaMeta) {
        this.propriedades = propriedades;
        if (propriedades.habilitado()) {
            aplicativoDaMeta.exigirAplicativoDaMeta();
        }
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!propriedades.habilitado() && handler instanceof HandlerMethod metodo
                        && AnnotatedElementUtils.hasAnnotation(metodo.getBeanType(), ExigeConversas.class)) {
                    throw ConversasException.indisponivel();
                }
                return true;
            }
        });
    }
}
