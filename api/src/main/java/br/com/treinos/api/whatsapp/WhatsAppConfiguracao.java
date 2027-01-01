package br.com.treinos.api.whatsapp;

import br.com.plataforma.comum.web.LimiteCorpoFilter;
import br.com.plataforma.comum.web.PlataformaWebProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.json.JsonMapper;

/** Com {@link WhatsAppProperties#habilitado()} falso, toda rota marcada com {@link ExigeWhatsApp} (no método ou no controller) responde 503. */
@Configuration
@EnableConfigurationProperties(WhatsAppProperties.class)
public class WhatsAppConfiguracao implements WebMvcConfigurer {

    private final WhatsAppProperties propriedades;

    public WhatsAppConfiguracao(WhatsAppProperties propriedades) {
        this.propriedades = propriedades;
    }

    /**
     * O teto geral de corpo (1 MiB, da plataforma) vale para tudo menos o {@code POST} do webhook da Meta, que agrupa avisos num
     * envio de até 3 MB e tem teto próprio no controller. Só o caminho exato escapa. O nome do bean substitui o da plataforma.
     */
    @Bean
    FilterRegistrationBean<LimiteCorpoFilter> limiteCorpoFilter(JsonMapper json, PlataformaWebProperties web) {
        var registro = new FilterRegistrationBean<LimiteCorpoFilter>(new LimiteCorpoFilter(json, web.limiteCorpoBytes()) {
            @Override
            protected boolean shouldNotFilter(HttpServletRequest request) {
                return "POST".equals(request.getMethod()) && WhatsAppWebhookController.ROTA.equals(request.getRequestURI());
            }
        });
        registro.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
        return registro;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (!propriedades.habilitado() && handler instanceof HandlerMethod metodo
                        && (metodo.hasMethodAnnotation(ExigeWhatsApp.class)
                        || AnnotatedElementUtils.hasAnnotation(metodo.getBeanType(), ExigeWhatsApp.class))) {
                    throw new WhatsAppIndisponivelException();
                }
                return true;
            }
        });
    }
}
