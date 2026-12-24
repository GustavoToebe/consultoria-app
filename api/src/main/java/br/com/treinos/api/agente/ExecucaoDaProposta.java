package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Cartão antigo de ação do assistente não executa: qualquer requisição com o cabeçalho {@value #CABECALHO} é 409 e a rota não roda.
 * Sem o cabeçalho, a rota comum (a tela) segue como sempre.
 */
@Configuration
public class ExecucaoDaProposta implements WebMvcConfigurer {

    public static final String CABECALHO = "X-Treinos-Agente-Proposta";

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                // o despacho de erro repete os cabeçalhos do pedido original
                if (request.getHeader(CABECALHO) != null && request.getDispatcherType() == DispatcherType.REQUEST) {
                    // o app antigo já trata este código como "não foi feito"
                    throw new ConflictException("O assistente não executa mais esta ação. Faça pela tela; nada foi alterado.",
                            "PROPOSTA_EXPIRADA");
                }
                return true;
            }
        });
    }
}
