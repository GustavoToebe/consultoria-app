package br.com.treinos.api.agente;

import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.auditoria.ViaAssistente;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.List;
import java.util.Set;

/**
 * Executa, uma vez só, a ação que a pessoa confirmou duas vezes no cartão do assistente: a requisição vem pela rota comum (com a permissão
 * dela) e traz o cabeçalho {@value #CABECALHO}. O cabeçalho nunca dá permissão, só pode recusar: presente e sem uma proposta liberada
 * para aquela pessoa, método e caminho, é 409 e a rota não roda. É o ÚLTIMO interceptor ({@code LOWEST_PRECEDENCE}): a trava "só os
 * próprios alunos", o Financeiro desligado e os outros recusam antes de a proposta ser gasta. O {@code @PreAuthorize} e a validação do
 * corpo rodam depois: recusando, a proposta termina {@code FALHOU} e fica no log.
 */
@Configuration
public class ExecucaoDaProposta implements WebMvcConfigurer {

    public static final String CABECALHO = "X-Treinos-Agente-Proposta";
    private static final String ATRIBUTO = ExecucaoDaProposta.class.getName();
    private static final Logger LOG = LoggerFactory.getLogger(ExecucaoDaProposta.class);

    private final PropostasDoAgente propostas;
    private final MemoriaDoAgente memoria;
    private final AgenteDisponibilidade disponibilidade;

    public ExecucaoDaProposta(PropostasDoAgente propostas, MemoriaDoAgente memoria, AgenteDisponibilidade disponibilidade) {
        this.propostas = propostas;
        this.memoria = memoria;
        this.disponibilidade = disponibilidade;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                String cabecalho = request.getHeader(CABECALHO);
                // o despacho de erro repete os cabeçalhos do pedido original
                if (cabecalho != null && request.getDispatcherType() == DispatcherType.REQUEST) iniciar(cabecalho, request);
                return true;
            }

            @Override
            public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
                if (request.getAttribute(ATRIBUTO) instanceof AgenteProposta p) {
                    request.removeAttribute(ATRIBUTO);
                    concluir(p, ex == null && response.getStatus() >= 200 && response.getStatus() < 300);
                }
            }
        }).order(Ordered.LOWEST_PRECEDENCE);
    }

    private void iniciar(String cabecalho, HttpServletRequest request) {
        if (!disponibilidade.disponivel()) throw new AgenteIndisponivelException();
        String nome = memoria.identidade().nome(); // antes de gastar a proposta
        String caminho = request.getRequestURI().substring(request.getContextPath().length());
        AgenteProposta p = propostas.iniciar(cabecalho, request.getMethod(), caminho, request.getParameter("versao"));
        request.setAttribute(ATRIBUTO, p);
        ViaAssistente.marcarCartao(nome, Set.copyOf(List.of(p.getAlvoId(), p.getAlunoId()))); // no acesso, o alvo é o próprio aluno
    }

    private void concluir(AgenteProposta p, boolean deuCerto) {
        ViaAssistente.limpar(); // daqui em diante o evento é da pessoa
        try {
            propostas.concluir(p, deuCerto);
        } catch (RuntimeException falha) {
            // a ação já foi confirmada ou desfeita: a proposta fica EXECUTANDO (nunca é reaproveitada) e a resposta não muda
            LOG.warn("Não gravou o fim da proposta do assistente: {}", falha.getClass().getSimpleName());
        }
    }
}
