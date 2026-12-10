package br.com.treinos.api.integracao;

import br.com.plataforma.comum.web.ApiException;
import br.com.plataforma.comum.web.RequestIdFilter;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.DispatcherServlet;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Instant;
import java.util.UUID;

/**
 * Captura os 5xx das rotas do app para o {@link RelatorioDeErros} (contrato v1, 6.2), no fim de cada requisição. Primeiro
 * interceptor da lista: roda o {@code afterCompletion} mesmo quando outro interceptor recusa no {@code preHandle}. A rota vai pelo
 * modelo ({@code /alunos/{id}}), nunca o caminho nem a query; erro previsto ({@link ApiException}) vai só com o código e
 * erro inesperado só com o tipo: nenhuma mensagem segue, porque pode repetir texto de provedor ou valores do banco. Erro lançado antes do
 * {@code DispatcherServlet} (filtros de segurança) não passa por aqui.
 */
@Configuration
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class CapturaDeErrosDeServidor implements WebMvcConfigurer {

    private final RelatorioDeErros relatorio;

    public CapturaDeErrosDeServidor(RelatorioDeErros relatorio) {
        this.relatorio = relatorio;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                if (response.getStatus() >= 500) {
                    relatorio.registrar(erro(request, response.getStatus(), ex));
                }
            }
        }).order(Ordered.HIGHEST_PRECEDENCE);
    }

    static RelatorioDeErros.Erro erro(HttpServletRequest request, int status, Exception ex) {
        Object lancada = ex != null ? ex : request.getAttribute(DispatcherServlet.EXCEPTION_ATTRIBUTE);
        String codigo = null;
        String mensagem = null;
        if (lancada instanceof ApiException previsto) {
            // Só o código: a mensagem de alguns 5xx repete texto de provedor externo, que pode trazer dado pessoal.
            codigo = previsto.getCodigo();
        } else if (lancada != null) {
            mensagem = "Erro inesperado (" + lancada.getClass().getSimpleName() + ")";
        }
        UUID tenant = TenantContext.get();
        UUID usuario = null;
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu) {
            tenant = eu.consultoriaId();
            usuario = eu.suporte() ? null : eu.usuarioId();
        }
        Object modelo = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        return new RelatorioDeErros.Erro(UUID.randomUUID(), Instant.now(), tenant, usuario, request.getMethod(),
                modelo instanceof String rota ? rota : null, status, codigo, mensagem, MDC.get(RequestIdFilter.MDC_KEY));
    }
}
