package br.com.treinos.api.versao;

import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.security.UsuarioAutenticado;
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
import java.util.Optional;

/**
 * Registra a versão do app de quem chama autenticado e, no BLOQUEIO, recusa ao APK antigo tudo o que não serve para enviar o que
 * está no aparelho. Sempre 403 {@code APP_DESATUALIZADO}: 401 renovaria a sessão, 404 apagaria registro salvo e 5xx repetiria para
 * sempre. As rotas sem sessão (login, renovação, públicas) não passam por aqui; a sessão é barrada em
 * {@link BloqueioDoAndroid#exigirParaSessao}. Roda logo depois do {@code AcessoSoAssinaturaInterceptor}.
 */
@Configuration
public class VersaoDoAppInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    public static final String CODIGO = "APP_DESATUALIZADO";

    private static final PathPatternRequestMatcher.Builder CAMINHO = PathPatternRequestMatcher.withDefaults();

    /** O que o APK antigo ainda precisa para esvaziar o aparelho. Rota nova de envio não entra: o APK antigo não a conhece. */
    static final List<RequestMatcher> PARA_ENVIAR = List.of(
            // Sem o /eu o app antigo abre como "saiu da conta" e a fila nem chega a rodar.
            le("/eu"), le("/termos"), post("/termos/aceite"),
            post("/aluno/execucoes/lote"), post("/aluno/mobilidade/registros"), post("/aluno/agua"), put("/aluno/agua/preferencia"),
            post("/aluno/marcacoes-da-dieta"), put("/aluno/marcacoes-da-dieta/preferencia"),
            post("/aluno/sessoes-concluidas"), put("/aluno/sessoes-concluidas/{sessao}/midias/{midia}"),
            post("/aluno/sessoes-concluidas/{sessao}/midias/{midia}/video/iniciar"),
            post("/aluno/sessoes-concluidas/{sessao}/midias/{midia}/video/confirmar"),
            post("/aluno/notas-de-exercicio"), post("/aluno/aparelhos"), post("/aluno/cardios"), put("/aluno/placas/{exercicio}"),
            // Formulários já começados: sem a leitura, o app antigo mostra erro mesmo com o rascunho salvo.
            le("/aluno/atualizacao"), le("/aluno/atualizacoes/{id}"), post("/aluno/atualizacao/enviar"),
            le("/aluno/fotos/configuracao"), post("/aluno/fotos"), CAMINHO.matcher(HttpMethod.DELETE, "/aluno/fotos/{id}"),
            le("/aluno/anamnese"), post("/aluno/anamnese/{id}/enviar"), le("/aluno/questionarios/imagens/{id}"),
            le("/aluno/coleta-de-avaliacao"), post("/aluno/coleta-de-avaliacao/{id}/fotos"),
            CAMINHO.matcher(HttpMethod.DELETE, "/aluno/coleta-de-avaliacao/{id}/fotos/{fotoId}"), post("/aluno/coleta-de-avaliacao/{id}/enviar"),
            CAMINHO.matcher("/aluno/push-token"), CAMINHO.matcher("/eu/push-token"));

    private final BloqueioDoAndroid bloqueio;
    private final VersaoDoAppRepositorio versoes;

    VersaoDoAppInterceptor(BloqueioDoAndroid bloqueio, VersaoDoAppRepositorio versoes) {
        this.bloqueio = bloqueio;
        this.versoes = versoes;
    }

    private static RequestMatcher le(String caminho) {
        return CAMINHO.matcher(HttpMethod.GET, caminho);
    }

    private static RequestMatcher post(String caminho) {
        return CAMINHO.matcher(HttpMethod.POST, caminho);
    }

    private static RequestMatcher put(String caminho) {
        return CAMINHO.matcher(HttpMethod.PUT, caminho);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).order(Ordered.HIGHEST_PRECEDENCE + 1);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu) || eu.suporte()) {
            return true;
        }
        Optional<ClienteDoApp> cliente = ClienteDoApp.de(request);
        if (cliente.isEmpty()) {
            return true;
        }
        versoes.registrar(eu.consultoriaId(), eu.usuarioId(), cliente.get());
        if (bloqueio.regra().barra(cliente.get(), BloqueioDoAndroid.Nivel.BLOQUEIO,
                () -> versoes.email(eu.consultoriaId(), eu.usuarioId()))
                && PARA_ENVIAR.stream().noneMatch(m -> m.matches(request))) {
            throw new ForbiddenException(bloqueio.regra().mensagem(), CODIGO);
        }
        return true;
    }
}
