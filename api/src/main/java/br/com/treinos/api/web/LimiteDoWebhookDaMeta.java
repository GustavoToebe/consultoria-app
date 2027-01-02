package br.com.treinos.api.web;

import br.com.plataforma.comum.web.LimiteCorpoFilter;
import br.com.plataforma.comum.web.PlataformaWebProperties;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import tools.jackson.databind.json.JsonMapper;

/**
 * O limite geral de 1 MiB da plataforma, menos no {@code POST} do webhook da Meta, que agrupa avisos e mensagens num envio de
 * até 3 MB. O webhook tem o próprio
 * teto e lê o corpo à mão ({@code WhatsAppWebhookController}). Substitui o bean da plataforma, com a mesma ordem e a mesma chave.
 */
@Configuration
public class LimiteDoWebhookDaMeta {

    static final String ROTA = "/publico/whatsapp/meta";

    @Bean
    @ConditionalOnProperty(prefix = "plataforma.web", name = "limite-corpo-ativo", havingValue = "true", matchIfMissing = true)
    public FilterRegistrationBean<LimiteCorpoFilter> limiteCorpoFilter(JsonMapper json, PlataformaWebProperties propriedades) {
        LimiteCorpoFilter filtro = new LimiteCorpoFilter(json, propriedades.limiteCorpoBytes()) {
            @Override
            protected boolean shouldNotFilter(HttpServletRequest request) {
                return "POST".equals(request.getMethod()) && ROTA.equals(request.getRequestURI());
            }
        };
        FilterRegistrationBean<LimiteCorpoFilter> registro = new FilterRegistrationBean<>(filtro);
        registro.setOrder(Ordered.HIGHEST_PRECEDENCE + 1);
        return registro;
    }
}
