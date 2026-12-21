package br.com.treinos.api.security;

import br.com.treinos.api.integracao.AcessoBloqueadoException;
import br.com.treinos.api.integracao.AcessoPorDireitos;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;

/**
 * Teste encerrado ({@link AcessoPorDireitos#TESTE_ENCERRADO}): o Administrador continua com a sessão, marcada pelo filtro JWT com
 * {@link #AUTORIDADE}, mas só usa a lista fechada abaixo; o resto dá 403 {@code ACESSO_BLOQUEADO} com {@code TESTE_ENCERRADO} em
 * {@code fieldErrors[0].field}. {@code /auth/refresh} e {@code /auth/logout} são públicas (o filtro não autentica nelas) e o
 * {@code AuthService} já as libera. Roda antes dos outros interceptores, para nenhum responder antes da trava.
 */
@Configuration
public class AcessoSoAssinaturaInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    /** Autoridade fora do catálogo (sem {@code PERM_}), só posta pelo filtro JWT, nunca do token. */
    public static final String AUTORIDADE = "SO_ASSINATURA";

    private static final PathPatternRequestMatcher.Builder CAMINHO = PathPatternRequestMatcher.withDefaults();
    /** Assinatura e faturas ficam todas sob {@code /minha-conta}; as rotas novas de assinatura entram ali. */
    static final List<RequestMatcher> PERMITIDAS = List.of(CAMINHO.matcher(HttpMethod.GET, "/eu"),
            CAMINHO.matcher("/minha-conta"), CAMINHO.matcher("/minha-conta/**"),
            // Busca de CEP do endereço ao completar dados de cobrança ou regularizar a conta.
            CAMINHO.matcher(HttpMethod.POST, "/enderecos/cep/consultar"),
            // Termos pendentes: o administrador precisa aceitá-los para seguir (o aceite é de qualquer usuário logado).
            CAMINHO.matcher(HttpMethod.GET, "/termos"), CAMINHO.matcher(HttpMethod.POST, "/termos/aceite"));

    private static final AcessoPorDireitos.Decisao RECUSA = new AcessoPorDireitos.Decisao(false,
            AcessoPorDireitos.MENSAGEM_TESTE_ADMINISTRADOR, AcessoPorDireitos.TESTE_ENCERRADO, false);

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).order(Ordered.HIGHEST_PRECEDENCE);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities().stream().noneMatch(a -> AUTORIDADE.equals(a.getAuthority()))
                || PERMITIDAS.stream().anyMatch(m -> m.matches(request))) {
            return true;
        }
        throw new AcessoBloqueadoException(RECUSA);
    }
}
