package br.com.treinos.api.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;

import java.time.Duration;
import java.util.Set;

/**
 * Regras da sessão de suporte da Central (contrato v1, 5.4). O operador entra na consultoria do código, nunca em outra, como o
 * usuário técnico "Suporte da Central" dela (V149): perfil Administrador, as mesmas permissões e funcionalidades do dono, e toda
 * ação vai para a auditoria com o {@code suporte_id} da sessão. A conta do técnico e a do cliente com a Central não se mexem:
 * escrita em {@code /auth/**} (menos o "Sair" do suporte), {@code /eu/**} (nome, senha, MFA, push, preferências), {@code /termos/**}
 * e {@code /minha-conta/**} (pagar a fatura da Central) dá 403 na cadeia de segurança.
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

    private static final Set<String> METODOS_DE_LEITURA = Set.of("GET", "HEAD");
    /** A única escrita do suporte em {@code /auth}: encerrar a própria sessão. */
    public static final String SAIR = "/auth/suporte/sair";

    /**
     * Barreira na cadeia de segurança, antes de qualquer controller (e da validação do corpo): o suporte não mexe na conta do
     * usuário técnico nem nas sessões de autenticação.
     */
    public static boolean contaBarrada(Authentication autenticacao, HttpServletRequest request) {
        if (!(autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioAutenticado u && u.suporte())
                || METODOS_DE_LEITURA.contains(request.getMethod())) {
            return false;
        }
        String caminho = request.getRequestURI().substring(request.getContextPath().length());
        return (caminho.startsWith("/auth/") && !SAIR.equals(caminho))
                || "/eu".equals(caminho) || caminho.startsWith("/eu/") || "/termos".equals(caminho) || caminho.startsWith("/termos/")
                || "/minha-conta".equals(caminho) || caminho.startsWith("/minha-conta/");
    }

    private SessaoDeSuporte() {
    }
}
