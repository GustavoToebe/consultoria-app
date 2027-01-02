package br.com.treinos.api.security;

import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.contratos.TravaPorContrato;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.regex.Pattern;

/**
 * Três travas do aluno, nesta ordem: contrato pendente vencido ({@link TravaPorContrato}, 403 {@code CONTRATO_PENDENTE}, D5),
 * acesso pausado por atraso (403 {@code ACESSO_PAUSADO_POR_ATRASO}) e prazo de acesso encerrado ({@link PoliticaDeAcesso}, 403
 * {@code ACESSO_ENCERRADO}; mesma lista do atraso). Cada uma deixa passar só a sua lista fechada: as rotas
 * {@code /aluno/contratos*} passam nas duas (D21, senão o aluno não consegue assinar) e as rotas de envio da fila offline só na do
 * contrato (D19). Todas consultam o banco a cada chamada e, se a consulta falhar, o erro sobe como 5xx: nunca libera. Só passa
 * sem consulta quem não é aluno (treinador, rota pública): não há o que travar.
 *
 * <p>Pausa por atraso ({@code aluno.acesso_desativado_motivo = 'ATRASO'}, V104; Fase 2, decisão manual do treinador): o aluno
 * continua entrando e mantendo sessão, mas só acessa a lista fechada de rotas necessárias para consultar sua situação, aceitar
 * termos, gerenciar conta/push, assinar contrato, regularizar o pagamento, sair do ranking, retirar o uso das fotos e do
 * feedback em posts e reduzir, desligar, apagar ou baixar o próprio ciclo menstrual. Qualquer outra rota devolve 403 {@code ACESSO_PAUSADO_POR_ATRASO}.
 */
@Component
public class AcessoPausadoInterceptor implements HandlerInterceptor {

    public static final String CODIGO = "ACESSO_PAUSADO_POR_ATRASO";
    public static final String CODIGO_CONTRATO = "CONTRATO_PENDENTE";
    public static final String CODIGO_ENCERRADO = "ACESSO_ENCERRADO";
    private static final String MENSAGEM_ENCERRADO = "Seu período de acesso terminou. Fale com o seu treinador.";
    private static final String MENSAGEM = "Seu acesso está pausado por atraso. Regularize o pagamento para continuar.";
    private static final String MENSAGEM_CONTRATO = "Você tem um contrato pendente de assinatura. Assine para continuar.";
    private static final String UUID_REGEX = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
    private static final Pattern LINK_OU_PIX = Pattern.compile("^/aluno/financeiro/cobrancas/" + UUID_REGEX + "/(link|pix)$");
    private static final Pattern CONTRATO_DO_ALUNO = Pattern.compile("^/aluno/contratos/" + UUID_REGEX + "(/arquivo)?$");
    private static final Pattern ASSINAR_CONTRATO = Pattern.compile("^/aluno/contratos/" + UUID_REGEX + "/assinar$");
    /** Overtraining Pay: Pix no app e fatura do Asaas (cartão fora do app); sem eles o aluno pausado não consegue regularizar. */
    private static final Pattern OVERTRAINING_PAY = Pattern.compile("^/aluno/financeiro/cobrancas/" + UUID_REGEX + "/overtraining-pay/(pix|fatura)$");
    private static final Pattern SITUACAO_COBRANCA = Pattern.compile("^/aluno/financeiro/cobrancas/" + UUID_REGEX + "/situacao$");

    private static final Pattern RESULTADO_DO_ALUNO = Pattern.compile("^/aluno/avaliacao/resultados/" + UUID_REGEX + "$");

    private final AlunoRepository alunos;
    private final TravaPorContrato trava;

    private final PoliticaDeAcesso politica;

    public AcessoPausadoInterceptor(AlunoRepository alunos, TravaPorContrato trava, PoliticaDeAcesso politica) {
        this.alunos = alunos;
        this.trava = trava;
        this.politica = politica;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        // Fail-open só nestes dois retornos, onde não há aluno a travar: sem sessão (rota pública; fora delas o Spring Security já
        // recusou antes de chegar aqui) e quem não é aluno (ou sessão de aluno sem cadastro, que toda rota do aluno já recusa).
        if (auth == null || !(auth.getPrincipal() instanceof UsuarioAutenticado eu)) {
            return true;
        }
        if (!"ALUNO".equals(eu.papel()) || eu.alunoId() == null) {
            return true;
        }
        String metodo = request.getMethod();
        String caminho = caminho(request);
        if (permitido(metodo, caminho)) {
            return true; // a lista do ATRASO está inteira dentro da lista do contrato
        }
        exigirSemTrava(eu, permitidoComContratoVencido(metodo, caminho));
        return true;
    }

    /** As três travas para uma rota liberada só em parte (sair do ranking passa; entrar é barrado pelo controller). */
    public void exigirSemTrava(UsuarioAutenticado eu) {
        exigirSemTrava(eu, false);
    }

    private void exigirSemTrava(UsuarioAutenticado eu, boolean passaNoContrato) {
        // A trava do contrato vem antes da do ATRASO; com a chave desligada ela nem consulta o banco.
        if (!passaNoContrato && trava.contratoPendenteVencido(eu.consultoriaId(), eu.alunoId())) {
            throw new ForbiddenException(MENSAGEM_CONTRATO, CODIGO_CONTRATO);
        }
        // O MANUAL não chega aqui: o usuário fica inativo e as sessões caem (o filtro JWT recusa antes).
        if (alunos.existsByIdAndAcessoDesativadoMotivo(eu.alunoId(), MotivoDoAcessoDesativado.ATRASO)) {
            throw new ForbiddenException(MENSAGEM, CODIGO);
        }
        if (politica.encerrado(eu.consultoriaId(), eu.alunoId())) {
            throw new ForbiddenException(MENSAGEM_ENCERRADO, CODIGO_ENCERRADO);
        }
    }

    private static String caminho(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contexto = request.getContextPath();
        if (contexto != null && !contexto.isEmpty() && uri.startsWith(contexto)) {
            return uri.substring(contexto.length());
        }
        return uri;
    }

    /** Lista fechada do ATRASO: situação, termos, conta, pagamento, ranking e ciclo (só para sair), mais as rotas {@code /aluno/contratos*} (D21). */
    static boolean permitido(String metodo, String caminho) {
        return doAtraso(metodo, caminho) || rotaDoContrato(metodo, caminho);
    }

    /** Lista fechada do contrato vencido: a do ATRASO mais as seis rotas de envio da fila offline, só POST (D19). */
    static boolean permitidoComContratoVencido(String metodo, String caminho) {
        return permitido(metodo, caminho) || ("POST".equals(metodo) && ("/aluno/execucoes/lote".equals(caminho)
                || "/aluno/mobilidade/registros".equals(caminho)
                || "/aluno/agua".equals(caminho)
                || "/aluno/sessoes-concluidas".equals(caminho)
                || "/aluno/aparelhos".equals(caminho)
                || "/aluno/cardios".equals(caminho)));
    }

    private static boolean rotaDoContrato(String metodo, String caminho) {
        if ("GET".equals(metodo)) {
            return "/aluno/contratos".equals(caminho) || CONTRATO_DO_ALUNO.matcher(caminho).matches();
        }
        return "POST".equals(metodo) && ASSINAR_CONTRATO.matcher(caminho).matches();
    }

    private static boolean doAtraso(String metodo, String caminho) {
        if ("GET".equals(metodo)) {
            return "/eu".equals(caminho)
                    || "/termos".equals(caminho)
                    || "/aluno/financeiro".equals(caminho)
                    || "/eu/contratacao".equals(caminho)
                    || "/aluno/contratacao".equals(caminho)
                    || "/aluno/meus-dados".equals(caminho)
                    || "/aluno/ciclo/exportacao".equals(caminho)
                    || "/aluno/avaliacao".equals(caminho)
                    || "/aluno/feedback-em-post".equals(caminho)
                    || RESULTADO_DO_ALUNO.matcher(caminho).matches()
                    || SITUACAO_COBRANCA.matcher(caminho).matches();
        }
        if ("PUT".equals(metodo)) {
            // Sair do ranking, reduzir o que a equipe vê do ciclo e retirar as fotos da página da consultoria e o uso do feedback em posts (LGPD); o controller barra quem pede para entrar ou ampliar.
            return "/eu/senha".equals(caminho) || "/aluno/gamificacao/ranking/participacao".equals(caminho)
                    || "/aluno/ciclo/compartilhamento".equals(caminho)
                    || "/aluno/avaliacao/fotos".equals(caminho) || "/aluno/feedback-em-post".equals(caminho);
        }
        if ("DELETE".equals(metodo)) {
            return "/aluno/push-token".equals(caminho) || "/aluno/ciclo".equals(caminho)
                    || "/aluno/avaliacao".equals(caminho);
        }
        if ("POST".equals(metodo)) {
            return "/termos/aceite".equals(caminho)
                    || "/aluno/ciclo/desativar".equals(caminho)
                    || "/aluno/conta/excluir".equals(caminho)
                    || "/aluno/conta/excluir/codigo".equals(caminho) // quem não tem senha exclui a conta pelo código do e-mail
                    || "/eu/senha/codigo".equals(caminho)
                    || "/eu/senha/criar".equals(caminho)
                    || "/aluno/financeiro/retorno-pagamento".equals(caminho)
                    || LINK_OU_PIX.matcher(caminho).matches()
                    || OVERTRAINING_PAY.matcher(caminho).matches();
        }
        return false;
    }
}
