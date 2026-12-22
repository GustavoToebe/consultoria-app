package br.com.treinos.api.agente;

import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.auditoria.ViaAssistente;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Set;
import java.util.UUID;

/**
 * Publicação pelo botão do chat: ela chega pela rota comum, com a permissão de quem clicou. O cabeçalho {@value #CABECALHO} só muda
 * o rótulo da auditoria, e só quando a mensagem é de uma conversa de quem está logado e propôs ou alterou aquele plano; qualquer
 * outra coisa é ignorada em silêncio.
 */
@Configuration
public class OrigemDoChat implements WebMvcConfigurer {

    public static final String CABECALHO = "X-Treinos-Agente-Mensagem";

    private final ConversasDoAgente conversas;
    private final MemoriaDoAgente memoria;

    public OrigemDoChat(ConversasDoAgente conversas, MemoriaDoAgente memoria) {
        this.conversas = conversas;
        this.memoria = memoria;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                marcar(request.getHeader(CABECALHO));
                return true;
            }

            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                ViaAssistente.limpar();
            }
        }).addPathPatterns("/planos-treino/*/publicar", "/planos-dieta/*/publicar", "/pastas/*/publicar");
    }

    private void marcar(String cabecalho) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (cabecalho == null || auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu) || !"TREINADOR".equals(eu.papel())) {
            return;
        }
        UUID mensagemId;
        try {
            mensagemId = UUID.fromString(cabecalho);
        } catch (IllegalArgumentException e) {
            return;
        }
        Set<UUID> planos = conversas.planosDaMensagem(mensagemId, eu.usuarioId());
        if (!planos.isEmpty()) ViaAssistente.marcar(memoria.identidade().nome(), planos);
    }
}
