package br.com.treinos.api.biblioteca;

import br.com.treinos.api.tenant.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.SequenceInputStream;
import java.nio.charset.StandardCharsets;

/**
 * ETag forte nas listas da biblioteca e do catálogo ({@code GET /alimentos}, {@code /exercicios}, {@code /exercicios/pagina} e
 * {@code /catalogo/*}): o MD5 do corpo que seria enviado, com a consultoria da sessão misturada, e {@code If-None-Match} igual
 * responde 304 sem corpo. O corpo continua sendo montado (economiza rede, não banco). Como o hash é do próprio corpo, o 304
 * só sai quando a resposta seria byte a byte a mesma para quem pede (permissões e filtros incluídos); a consultoria no cálculo
 * faz o ETag de uma nunca valer na outra. {@code Cache-Control: private, no-cache}: só o navegador guarda, e sempre revalida.
 * Nenhuma dessas rotas é {@code no-store}; rota que puser {@code no-store} fica sem ETag (regra do próprio filtro).
 */
@Configuration
class EtagDaBiblioteca {

    static final String[] ROTAS = {"/alimentos", "/exercicios", "/exercicios/pagina", "/catalogo/*"};

    @Bean
    FilterRegistrationBean<ShallowEtagHeaderFilter> etagDaBibliotecaFiltro() {
        // Ordem padrão (a mais baixa): roda dentro da cadeia de segurança, com o TenantContext da sessão ainda preenchido.
        FilterRegistrationBean<ShallowEtagHeaderFilter> registro = new FilterRegistrationBean<>(new PorConsultoria());
        registro.addUrlPatterns(ROTAS);
        return registro;
    }

    static final class PorConsultoria extends ShallowEtagHeaderFilter {

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
                throws ServletException, IOException {
            if ("GET".equals(request.getMethod())) {
                // Posto antes: a segurança só escreve o no-store padrão quando a resposta não tem Cache-Control.
                response.setHeader(HttpHeaders.CACHE_CONTROL, "private, no-cache");
            }
            super.doFilterInternal(request, response, filterChain);
        }

        @Override
        protected String generateETagHeaderValue(InputStream corpo, boolean fraco) throws IOException {
            byte[] consultoria = (TenantContext.get() + ":").getBytes(StandardCharsets.UTF_8);
            return super.generateETagHeaderValue(new SequenceInputStream(new ByteArrayInputStream(consultoria), corpo), fraco);
        }
    }
}
