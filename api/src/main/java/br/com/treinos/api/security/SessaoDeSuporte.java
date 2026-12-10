package br.com.treinos.api.security;

import br.com.treinos.api.equipe.CatalogoPermissoes;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;

import java.time.Duration;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Regras da sessão de suporte da Central (contrato v1, 5.4). O operador entra na consultoria do código, nunca em outra, e só
 * <b>lê</b>: as permissões são as de "Consultar" do catálogo que não são dado sensível, menos a dieta (dado sensível pela LGPD,
 * {@code AGENTS.md}, mesmo sem a marca no catálogo). Escrita (qualquer método além de GET e HEAD) não tem papel nem permissão
 * nenhuma, só {@link #AUTORIDADE}, que vale apenas para o "Sair" do suporte: toda rota com {@code @PreAuthorize} responde 403.
 * O operador não é usuário da consultoria; o {@code usuarioId} do principal é o id do código, que não existe em {@code usuario}.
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

    public static final Set<String> PERMISSOES = CatalogoPermissoes.CATALOGO.stream()
            .filter(p -> !p.sensivel() && p.codigo().endsWith("_LER") && !"DIETA_LER".equals(p.codigo()))
            .map(CatalogoPermissoes.Permissao::codigo)
            .collect(Collectors.toUnmodifiableSet());

    /** Métodos em que o suporte recebe as permissões de leitura; nos outros, só {@link #AUTORIDADE}. */
    public static final Set<String> METODOS_DE_LEITURA = Set.of("GET", "HEAD");
    /** A única escrita do suporte: encerrar a própria sessão. */
    public static final String SAIR = "/auth/suporte/sair";

    /**
     * Barreira na cadeia de segurança, antes de qualquer controller: escrita do suporte que não seja o "Sair" dá 403 já na
     * autorização da requisição, sem depender do {@code @PreAuthorize} de cada rota (nem da validação do corpo, que roda antes dele).
     */
    public static boolean escritaBarrada(Authentication autenticacao, HttpServletRequest request) {
        return autenticacao != null && autenticacao.getPrincipal() instanceof UsuarioAutenticado u && u.suporte()
                && !METODOS_DE_LEITURA.contains(request.getMethod())
                && !SAIR.equals(request.getRequestURI().substring(request.getContextPath().length()));
    }

    private SessaoDeSuporte() {
    }
}
