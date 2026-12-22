package br.com.treinos.api.agente;

import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;

/** O usuário logado na thread da requisição (o assistente roda inteiro nela: tenant e segurança são ThreadLocal). */
final class AgenteSessao {

    private AgenteSessao() {
    }

    static UsuarioAutenticado usuario() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof UsuarioAutenticado eu) {
            return eu;
        }
        throw new AccessDeniedException("Sem sessão.");
    }
}
