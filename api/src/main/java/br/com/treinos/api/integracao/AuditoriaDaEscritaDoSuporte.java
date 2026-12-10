package br.com.treinos.api.integracao;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.security.SessaoDeSuporte;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Set;

/**
 * Toda escrita feita numa sessão de suporte da Central (contrato v1, 5.4: o app audita as ações com o operador) vira um evento
 * {@code SUPORTE_ESCRITA} com o método, a rota pelo <b>modelo</b> ({@code /alunos/{id}}) e o status, mesmo quando a rota não tem
 * {@code @Auditar} ou falhou. Nada de corpo, query nem ids: sem dado pessoal. Grava em transação própria, depois da resposta: a
 * ação já foi confirmada ou desfeita, e a falha daqui não muda a resposta (só vai ao log). O "Sair" já tem {@code SUPORTE_ENCERRADO}.
 */
@Configuration
public class AuditoriaDaEscritaDoSuporte implements WebMvcConfigurer {

    public static final String ACAO = "SUPORTE_ESCRITA";
    private static final Logger LOG = LoggerFactory.getLogger(AuditoriaDaEscritaDoSuporte.class);
    private static final Set<String> LEITURA = Set.of("GET", "HEAD", "OPTIONS");

    private final Auditoria auditoria;
    private final TransactionTemplate propria;

    public AuditoriaDaEscritaDoSuporte(Auditoria auditoria, PlatformTransactionManager transacoes) {
        this.auditoria = auditoria;
        this.propria = new TransactionTemplate(transacoes);
        this.propria.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                registrar(request, response.getStatus());
            }
        }).order(Ordered.HIGHEST_PRECEDENCE + 1);
    }

    void registrar(HttpServletRequest request, int status) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu) || !eu.suporte() || LEITURA.contains(request.getMethod())) {
            return;
        }
        Object modelo = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String rota = modelo instanceof String m ? m : "(rota desconhecida)";
        if (SessaoDeSuporte.SAIR.equals(rota)) {
            return;
        }
        String resumo = request.getMethod() + " " + rota + " → " + status;
        try {
            propria.executeWithoutResult(s -> auditoria.registrarDoSuporte(eu.consultoriaId(), eu.usuarioId(), eu.suporteId(), ACAO,
                    "SUPORTE", eu.suporteId(), resumo.length() > 200 ? resumo.substring(0, 200) : resumo));
        } catch (RuntimeException falha) {
            LOG.warn("Não gravou a auditoria da escrita do suporte ({} {}): {}", request.getMethod(), rota, falha.getClass().getSimpleName());
        }
    }
}
