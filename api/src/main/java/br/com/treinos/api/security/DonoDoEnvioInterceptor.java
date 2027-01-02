package br.com.treinos.api.security;

import br.com.plataforma.comum.web.ConflictException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * O app diz de quem é o envio que estava na fila ({@code X-Dono-Do-Envio}); com a sessão de outra pessoa, 409 antes de ler o
 * corpo. O valor do cliente só serve para recusar, nunca para autorizar, e sem o cabeçalho nada muda. Vem antes das travas do
 * aluno: o envio alheio não pode virar "acesso pausado" nem "fora do plano" para quem o criou.
 */
@Configuration
public class DonoDoEnvioInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    public static final String CABECALHO = "X-Dono-Do-Envio";
    public static final String CODIGO = "ENVIO_DE_OUTRA_CONTA";

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).order(Ordered.HIGHEST_PRECEDENCE);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String dono = request.getHeader(CABECALHO);
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (dono != null && auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu
                && !eu.usuarioId().toString().equalsIgnoreCase(dono.strip())) {
            throw new ConflictException("Este envio é de outra conta. Entre de novo para enviar.", CODIGO);
        }
        return true;
    }
}
