package br.com.treinos.api.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.AndRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

import java.time.Duration;
import java.util.List;
import java.util.Set;

/**
 * Regras da sessão de suporte da Central (contrato v1, 5.4). O operador entra na consultoria do código, nunca em outra, como o
 * usuário técnico "Suporte da Central" dela (V149): perfil Administrador, as mesmas permissões e funcionalidades do dono, e toda
 * ação vai para a auditoria com o {@code suporte_id} da sessão. Algumas escritas nunca são do suporte ({@link #CONTA_E_EQUIPE}) e
 * outras ficam barradas até decisão ({@link #SENSIVEIS}); as conversas do WhatsApp nem se leem ({@link #NEM_LER}): 403 na cadeia de segurança, antes da validação do corpo e de qualquer
 * {@code @PreAuthorize}. O caminho é casado como o Spring MVC o casa ({@link PathPatternRequestMatcher}: decodificado), então
 * {@code /%65u/...} não escapa de {@code /eu/**}.
 */
public final class SessaoDeSuporte {

    /** Validade do token de suporte e da janela em que o código trocado ainda vale (sem refresh). */
    public static final Duration VALIDADE = Duration.ofMinutes(30);
    /** Validade do código entregue à Central (contrato 5.4: 2 minutos). */
    public static final Duration VALIDADE_DO_CODIGO = Duration.ofMinutes(2);
    /** Autoridade de quem está numa sessão de suporte; nenhum usuário a tem, e ela nunca entra no catálogo. */
    public static final String AUTORIDADE = "SUPORTE";
    /** Versão gravada no token de suporte (o código não tem versão de credenciais). */
    public static final long VERSAO = 0;
    /** A única escrita do suporte em {@code /auth}: encerrar a própria sessão. */
    public static final String SAIR = "/auth/suporte/sair";

    private static final Set<String> METODOS_DE_LEITURA = Set.of("GET", "HEAD", "OPTIONS");
    private static final PathPatternRequestMatcher.Builder CAMINHO = PathPatternRequestMatcher.withDefaults();
    private static final RequestMatcher O_SAIR = CAMINHO.matcher(HttpMethod.POST, SAIR);

    /**
     * Nunca pelo suporte: a conta do usuário técnico (nome, senha, MFA, push, termos, Google Agenda), as sessões de autenticação, a fatura do cliente
     * com a Central e a equipe (convite, membros, perfis: senão o operador criaria um Administrador permanente para si).
     * Tarefas são lista pessoal e sem auditoria própria.
     */
    static final List<RequestMatcher> CONTA_E_EQUIPE = List.of(
            CAMINHO.matcher("/auth/**"), CAMINHO.matcher("/eu"), CAMINHO.matcher("/eu/**"),
            CAMINHO.matcher("/termos"), CAMINHO.matcher("/termos/**"),
            CAMINHO.matcher("/minha-conta"), CAMINHO.matcher("/minha-conta/**"),
            CAMINHO.matcher("/usuarios"), CAMINHO.matcher("/usuarios/**"), CAMINHO.matcher("/perfis"), CAMINHO.matcher("/perfis/**"),
            // A conta do Google é pessoal: o operador não liga a dele ao usuário técnico.
            CAMINHO.matcher("/agenda/google/**"),
            CAMINHO.matcher("/tarefas"), CAMINHO.matcher("/tarefas/**"));

    /**
     * Dinheiro, WhatsApp e acesso do aluno: barrados até o Gustavo decidir (recomendação da revisão de segurança, 10/12). Para
     * liberar um grupo ao suporte, tire as linhas dele desta lista (e o caso do teste {@code SuporteDaCentralIntegrationTest}).
     */
    static final List<RequestMatcher> SENSIVEIS = List.of(
            CAMINHO.matcher("/financeiro/formas-de-recebimento"), CAMINHO.matcher("/financeiro/formas-de-recebimento/**"),
            // Criar, editar e copiar os dados de uma conta: trocar o número desvia pagamento. "padroes" não é uma conta.
            CAMINHO.matcher(HttpMethod.POST, "/financeiro/contas"),
            new AndRequestMatcher(CAMINHO.matcher(HttpMethod.PUT, "/financeiro/contas/{id}"),
                    new NegatedRequestMatcher(CAMINHO.matcher("/financeiro/contas/padroes"))),
            CAMINHO.matcher(HttpMethod.POST, "/financeiro/contas/{id}/dados"),
            // Excluir ou arquivar tira a conta dos padrões e, ao excluir, apaga os dados.
            CAMINHO.matcher(HttpMethod.DELETE, "/financeiro/contas/{id}"),
            CAMINHO.matcher(HttpMethod.POST, "/financeiro/contas/{id}/arquivar"),
            CAMINHO.matcher("/financeiro/overtraining-pay"), CAMINHO.matcher("/financeiro/overtraining-pay/**"),
            CAMINHO.matcher("/financeiro/recebimento-online"), CAMINHO.matcher("/financeiro/recebimento-online/**"),
            CAMINHO.matcher("/financeiro/kiwify"), CAMINHO.matcher("/financeiro/kiwify/**"),
            CAMINHO.matcher("/whatsapp/conexao"), CAMINHO.matcher("/whatsapp/conexao/**"),
            CAMINHO.matcher("/whatsapp/conversas/**"),
            CAMINHO.matcher(HttpMethod.PUT, "/alunos/{id}/acesso"), CAMINHO.matcher(HttpMethod.PUT, "/alunos/{id}/acesso/email"),
            CAMINHO.matcher(HttpMethod.POST, "/alunos/{id}/convite"),
            CAMINHO.matcher(HttpMethod.POST, "/alunos/lote/convites"), CAMINHO.matcher(HttpMethod.POST, "/alunos/lote/acesso/liberar"));

    /** Conversa de terceiros: o suporte não abre, nem para ler. A conexão segue legível (a escrita dela está em {@link #SENSIVEIS}). */
    private static final List<RequestMatcher> NEM_LER = List.of(CAMINHO.matcher("/whatsapp/conversas"),
            CAMINHO.matcher("/whatsapp/conversas/**"));
    private static final RequestMatcher A_CONEXAO_DAS_CONVERSAS = CAMINHO.matcher("/whatsapp/conversas/conexao");

    /** O que o suporte não faz: escrita barrada (além de GET, HEAD e OPTIONS; o "Sair" passa) e a leitura das conversas. */
    public static boolean barrada(Authentication autenticacao, HttpServletRequest request) {
        if (!(autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioAutenticado u && u.suporte())
                || O_SAIR.matches(request)) {
            return false;
        }
        if (NEM_LER.stream().anyMatch(m -> m.matches(request)) && !A_CONEXAO_DAS_CONVERSAS.matches(request)) {
            return true;
        }
        if (METODOS_DE_LEITURA.contains(request.getMethod())) {
            return false;
        }
        return CONTA_E_EQUIPE.stream().anyMatch(m -> m.matches(request)) || SENSIVEIS.stream().anyMatch(m -> m.matches(request));
    }

    private SessaoDeSuporte() {
    }
}
