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
 * Bloqueio com código ({@link AcessoPorDireitos#TESTE_ENCERRADO} ou {@link AcessoPorDireitos#ATRASO_PAGAMENTO}): o Administrador
 * continua com a sessão, marcada pelo filtro JWT com a autoridade de {@link #autoridade(String)}, mas só usa a lista fechada do seu
 * caso; o resto dá 403 {@code ACESSO_BLOQUEADO} com o código em {@code fieldErrors[0].field}. No atraso a lista é só a de pagar (sem
 * assinar, trocar dados de cobrança ou buscar CEP). {@code /auth/refresh} e {@code /auth/logout} são públicas (o filtro não
 * autentica nelas) e o {@code AuthService} já as libera. Roda antes dos outros interceptores, para nenhum responder antes da trava.
 */
@Configuration
public class AcessoSoAssinaturaInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    /** Autoridades fora do catálogo (sem {@code PERM_}), só postas pelo filtro JWT, nunca do token. */
    private static final String SO_ASSINATURA = "SO_ASSINATURA";
    private static final String SO_PAGAMENTO = "SO_PAGAMENTO";

    private static final PathPatternRequestMatcher.Builder CAMINHO = PathPatternRequestMatcher.withDefaults();
    /** Assinatura e faturas ficam todas sob {@code /minha-conta}; as rotas novas de assinatura entram ali. */
    private static final List<RequestMatcher> PARA_ASSINAR = List.of(CAMINHO.matcher(HttpMethod.GET, "/eu"),
            CAMINHO.matcher("/minha-conta"), CAMINHO.matcher("/minha-conta/**"),
            // Busca de CEP do endereço ao completar dados de cobrança ou regularizar a conta.
            CAMINHO.matcher(HttpMethod.POST, "/enderecos/cep/consultar"),
            // Termos pendentes: o administrador precisa aceitá-los para seguir (o aceite é de qualquer usuário logado).
            CAMINHO.matcher(HttpMethod.GET, "/termos"), CAMINHO.matcher(HttpMethod.POST, "/termos/aceite"));

    /** Atraso (contrato 6.7.1): ver a conta, o link, o Pix e a situação da cobrança. Rota nova de pagamento entra aqui. */
    private static final List<RequestMatcher> PARA_PAGAR = List.of(CAMINHO.matcher(HttpMethod.GET, "/eu"),
            CAMINHO.matcher(HttpMethod.GET, "/minha-conta"), CAMINHO.matcher(HttpMethod.GET, "/minha-conta/consumo"),
            CAMINHO.matcher(HttpMethod.POST, "/minha-conta/cobrancas/{id}/pagar"),
            CAMINHO.matcher(HttpMethod.POST, "/minha-conta/cobrancas/{id}/asaas/pix"),
            CAMINHO.matcher(HttpMethod.GET, "/minha-conta/cobrancas/{id}/situacao"),
            CAMINHO.matcher(HttpMethod.GET, "/termos"), CAMINHO.matcher(HttpMethod.POST, "/termos/aceite"));

    public static String autoridade(String bloqueio) {
        return AcessoPorDireitos.ATRASO_PAGAMENTO.equals(bloqueio) ? SO_PAGAMENTO : SO_ASSINATURA;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).order(Ordered.HIGHEST_PRECEDENCE);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return true;
        }
        boolean atraso = auth.getAuthorities().stream().anyMatch(a -> SO_PAGAMENTO.equals(a.getAuthority()));
        boolean travado = atraso || auth.getAuthorities().stream().anyMatch(a -> SO_ASSINATURA.equals(a.getAuthority()));
        if (!travado || (atraso ? PARA_PAGAR : PARA_ASSINAR).stream().anyMatch(m -> m.matches(request))) {
            return true;
        }
        throw new AcessoBloqueadoException(new AcessoPorDireitos.Decisao(false,
                atraso ? AcessoPorDireitos.MENSAGEM_ATRASO_ADMINISTRADOR : AcessoPorDireitos.MENSAGEM_TESTE_ADMINISTRADOR,
                atraso ? AcessoPorDireitos.ATRASO_PAGAMENTO : AcessoPorDireitos.TESTE_ENCERRADO, false));
    }
}
