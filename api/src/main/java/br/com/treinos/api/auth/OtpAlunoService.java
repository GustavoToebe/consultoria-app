package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.seguranca.login.LimiteLogin;
import br.com.plataforma.comum.web.UnauthorizedException;
import br.com.treinos.api.auth.CodigoLoginEmailRepositorio.Finalidade;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.RemetenteDaConsultoria;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.web.Emails;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Código de 6 dígitos que o aluno recebe no e-mail (D3, D6, D14): entrar sem senha, criar a senha e excluir a conta. O código vale
 * 10 minutos, é de uso único, de uma só finalidade (o de entrar não exclui a conta) e só o hash dele vai ao banco
 * ({@link CodigoLoginEmailRepositorio}). Cada código aguenta 5 erros (no quinto é apagado) e cada e-mail, somando as finalidades,
 * 5 pedidos por hora e 10 erros por dia ({@link LimiteTentativas}). No pedido de entrada, passado disso é 429 e e-mail sem acesso é
 * 404 (05/12, {@link #solicitarEntrada}); no pedido de quem já está logado, passado disso não envia e responde 202.
 * Nunca e-mail nem código em log.
 *
 * <p>Sem transação no topo e sem {@code TenantContext}: a rota é pública e o {@code Usuario} é global. Quem pode receber código é
 * só {@code Usuario} ALUNO ativo: inativar o aluno, desativar o acesso pela equipe e anonimizar já desligam {@code usuario.ativo};
 * a pausa por atraso mantém o login, como o da senha. A conferência roda numa transação que <b>não lança</b>: o erro vira
 * retorno, para a tentativa somada não ser desfeita com a exceção.</p>
 */
@Service
public class OtpAlunoService {

    private static final Logger LOG = LoggerFactory.getLogger(OtpAlunoService.class);

    static final int TENTATIVAS_POR_CODIGO = 5;
    /** Origem do teto diário de quem já está logado (criar senha, excluir conta): outro balde que o dos IPs de quem chuta de fora. */
    private static final String ORIGEM_DA_SESSAO = "sessao";
    static final Duration VALIDADE = Duration.ofMinutes(10);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UsuarioRepository usuarios;
    private final CodigoLoginEmailRepositorio codigos;
    private final LimiteTentativas limite;
    private final LimiteLogin limiteLogin;
    private final CadastroTreinadorService cadastro;
    private final AuthService auth;
    private final ConsultoriaRepository consultorias;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final TransactionTemplate transacao;

    public OtpAlunoService(UsuarioRepository usuarios, CodigoLoginEmailRepositorio codigos, LimiteTentativas limite,
                           LimiteLogin limiteLogin, CadastroTreinadorService cadastro, AuthService auth,
                           ConsultoriaRepository consultorias, ObjectProvider<EnviadorDeEmail> emails,
                           PlatformTransactionManager transacoes) {
        this.usuarios = usuarios;
        this.codigos = codigos;
        this.limite = limite;
        this.limiteLogin = limiteLogin;
        this.cadastro = cadastro;
        this.auth = auth;
        this.consultorias = consultorias;
        this.emails = emails;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Há envio de e-mail de verdade (a mesma regra do cadastro de treinador: o provedor {@code log} só finge). */
    public boolean disponivel() {
        return cadastro.emailDisponivel();
    }

    /**
     * Pedido da tela de entrada (decisão de 05/12: avisar na hora, com o Turnstile e o limite por IP já cobrados por quem chama). Sem
     * e-mail de verdade, 503 {@code CODIGO_INDISPONIVEL}; par e-mail e IP no teto de erros do dia, ou IP no teto diário de e-mails sem
     * acesso, 429 {@code LOGIN_LIMITADO}; e-mail sem aluno que possa entrar, 404 {@code OTP_EMAIL_SEM_ACESSO} (a mesma resposta para
     * todos os casos, sem gastar a cota por hora do e-mail); conta que pode entrar passada dos 5 pedidos por hora, 429; senão envia.
     */
    public void solicitarEntrada(String email, String ip) {
        if (!disponivel()) {
            throw new CodigoIndisponivelException();
        }
        String normalizado = Emails.normalizar(email);
        limite.otpErrosDoDiaNoPedido(normalizado, ip);
        // Antes da busca e para todo pedido: depois do teto, quem varre e-mails não distingue mais 429 de 202.
        limite.otpSemAcessoBloqueado(ip);
        Usuario usuario = usuarios.buscarPorEmail(normalizado).filter(OtpAlunoService::aluno).orElse(null);
        if (usuario == null) {
            limite.otpSemAcesso(ip);
            throw new OtpEmailSemAcessoException();
        }
        limite.otpPedidoDeEntrada(normalizado);
        enviar(usuario, Finalidade.LOGIN);
    }

    /**
     * Pedido do aluno já logado (criar a senha, excluir a conta): sem e-mail de verdade responde 503 (não finge que enviou); passado dos
     * limites do e-mail não envia e quem chama responde 202 do mesmo jeito.
     */
    public void solicitarParaSessao(UUID usuarioId, Finalidade finalidade) {
        if (!disponivel()) {
            throw new CodigoIndisponivelException();
        }
        Usuario usuario = usuarios.findById(usuarioId).filter(OtpAlunoService::aluno)
                .orElseThrow(() -> new UnauthorizedException("Sessão inválida ou expirada. Entre de novo."));
        String normalizado = Emails.normalizar(usuario.getEmail());
        if (limite.otpPedidoPorEmailCabe(normalizado) && limite.otpErrosDoDiaCabem(normalizado, ORIGEM_DA_SESSAO)) {
            enviar(usuario, finalidade);
        }
    }

    /**
     * Entra com o código: devolve a sessão como o login com senha. IP e conta passam pelo limite do módulo de autenticação (429
     * {@code LOGIN_LIMITADO}, que o controller traduz); qualquer falha de código dá o mesmo 401.
     */
    public AuthService.Sessao entrar(String email, String codigo, String ip) {
        String normalizado = Emails.normalizar(email);
        // "otp:" separa a conta do /auth/login: sem o prefixo, erros de código com o e-mail de um treinador travariam o login com senha dele.
        limiteLogin.registrar(ip, "otp:" + normalizado);
        Usuario usuario = usuarios.buscarPorEmail(normalizado).filter(OtpAlunoService::aluno).orElse(null);
        conferir(usuario, normalizado, ip, Finalidade.LOGIN, codigo, OtpAlunoService::codigoInvalidoNaEntrada);
        // Relê: a conferência pode ter descartado a senha provisória (a versão das credenciais mudou).
        Usuario atual = usuarios.findById(usuario.getId()).orElseThrow(OtpAlunoService::codigoInvalidoNaEntrada);
        return auth.sessaoNova(atual);
    }

    /**
     * Confere e consome o código de um aluno logado (criar senha, excluir conta). Falha = 400 {@code CODIGO_INVALIDO}, nunca 401: o
     * app trataria como sessão perdida. Deve rodar fora de qualquer transação de quem chama, para o erro somado ficar gravado.
     */
    public void conferirDaSessao(UUID usuarioId, Finalidade finalidade, String codigo) {
        Usuario usuario = usuarios.findById(usuarioId).filter(OtpAlunoService::aluno).orElse(null);
        String normalizado = usuario == null ? "" : Emails.normalizar(usuario.getEmail());
        conferir(usuario, normalizado, ORIGEM_DA_SESSAO, finalidade, codigo, OtpAlunoService::codigoInvalidoNaSessao);
    }

    private void conferir(Usuario usuario, String emailNormalizado, String ip, Finalidade finalidade, String codigo,
                          java.util.function.Supplier<? extends RuntimeException> recusa) {
        // Antes de comparar: o e-mail que já errou o teto do dia não confere mais nada, nem com o código certo.
        if (!limite.otpErrosDoDiaCabem(emailNormalizado, ip)) {
            throw recusa.get();
        }
        Resultado resultado = usuario == null ? Resultado.SEM_CODIGO : conferirEConsumir(usuario.getId(), finalidade, codigo);
        if (resultado != Resultado.VALEU) {
            // Só código vivo errado soma no balde do dia do e-mail: sem código guardado (inclui e-mail desconhecido) quem chuta não
            // trava a entrada alheia, que antes exigiria passar o Turnstile do pedido. O limite por IP e o do código seguem valendo.
            if (resultado == Resultado.ERROU) {
                limite.otpErrou(emailNormalizado, ip);
            }
            throw recusa.get();
        }
    }

    private enum Resultado { VALEU, ERROU, SEM_CODIGO }

    /** Numa transação que não lança: uma tentativa errada fica gravada. Confere em tempo constante e consome o certo. */
    private Resultado conferirEConsumir(UUID usuarioId, Finalidade finalidade, String codigo) {
        String informado = hash(usuarioId, finalidade, codigo == null ? "" : codigo.replaceAll("\\s+", ""));
        Resultado resultado = transacao.execute(status -> {
            var guardado = codigos.travar(usuarioId, finalidade).orElse(null);
            if (guardado == null) {
                return Resultado.SEM_CODIGO;
            }
            if (!guardado.expiraEm().isAfter(Instant.now()) || guardado.tentativas() >= TENTATIVAS_POR_CODIGO) {
                codigos.apagar(usuarioId, finalidade);
                return Resultado.SEM_CODIGO;
            }
            boolean confere = MessageDigest.isEqual(informado.getBytes(StandardCharsets.UTF_8),
                    guardado.hash().getBytes(StandardCharsets.UTF_8));
            if (!confere) {
                codigos.registrarErro(usuarioId, finalidade, TENTATIVAS_POR_CODIGO);
                return Resultado.ERROU;
            }
            codigos.apagar(usuarioId, finalidade);
            if (finalidade == Finalidade.LOGIN) {
                descartarSenhaProvisoria(usuarioId);
            }
            return Resultado.VALEU;
        });
        return resultado == null ? Resultado.SEM_CODIGO : resultado;
    }

    /**
     * Entrar pelo código enquanto valia a senha provisória do treinador: o código prova o e-mail, então a provisória (que a equipe
     * conhece) sai e a conta fica só com código. Sem isso o primeiro refresh daria 401 ({@code trocar_senha} ligado).
     */
    private void descartarSenhaProvisoria(UUID usuarioId) {
        usuarios.buscarParaAlterar(usuarioId).filter(Usuario::isTrocarSenha).ifPresent(u -> {
            u.descartarSenhaProvisoria();
            usuarios.saveAndFlush(u);
        });
    }

    /** Grava o código (uma instrução, sem corrida) e só então manda o e-mail, fora da requisição, como o cadastro de treinador. */
    private void enviar(Usuario usuario, Finalidade finalidade) {
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (envio == null) {
            return;
        }
        String codigo = "%06d".formatted(RANDOM.nextInt(1_000_000));
        codigos.substituir(usuario.getId(), finalidade, hash(usuario.getId(), finalidade, codigo), Instant.now().plus(VALIDADE));
        EnviadorDeEmail.Mensagem mensagem = mensagem(usuario, finalidade, codigo);
        Thread.ofVirtual().name("otp-aluno-email").start(() -> {
            try {
                envio.enviar(mensagem);
            } catch (RuntimeException falha) {
                LOG.warn("Código do aluno gravado, mas o e-mail não foi enviado ({}).", falha.getClass().getSimpleName());
            }
        });
    }

    /**
     * SHA-256 do código com o usuário e a finalidade como sal: o espaço de 6 dígitos é pequeno, então o sal só impede tabela pronta e
     * o reaproveitamento entre contas. A proteção de verdade são os limites (5 erros por código, 10 por e-mail por dia).
     */
    // shortcut: SHA-256 salgado em vez de HMAC com segredo do servidor, o código vale 10 min e erra no máximo 10 vezes por dia; trocar se o banco passar a ser lido por terceiros.
    static String hash(UUID usuarioId, Finalidade finalidade, String codigo) {
        return OpaqueTokenGenerator.hash(usuarioId + ":" + finalidade.name() + ":" + codigo);
    }

    private static boolean aluno(Usuario usuario) {
        return usuario.getPapel() == Papel.ALUNO && usuario.isAtivo() && usuario.getAlunoId() != null;
    }

    private static UnauthorizedException codigoInvalidoNaEntrada() {
        return new UnauthorizedException("Código inválido ou expirado.", "CREDENCIAIS_INVALIDAS");
    }

    private static br.com.plataforma.comum.web.BadRequestException codigoInvalidoNaSessao() {
        return new br.com.plataforma.comum.web.BadRequestException("Código inválido ou expirado.", "CODIGO_INVALIDO");
    }

    /** Texto fixo: o código sob a marca "Seu código:" e só o nome da consultoria; nada que a pessoa digitou. */
    private EnviadorDeEmail.Mensagem mensagem(Usuario usuario, Finalidade finalidade, String codigo) {
        Consultoria consultoria = consultorias.findById(usuario.getConsultoriaId()).orElse(null);
        String de = consultoria == null || consultoria.getNome() == null || consultoria.getNome().isBlank() ? ""
                : " - " + consultoria.getNome().replaceAll("[\\r\\n]+", " ").strip();
        // Expressão (exaustiva sobre o enum): finalidade nova sem texto não compila.
        String assunto = switch (finalidade) {
            case CRIAR_SENHA -> "Código para criar sua senha" + de;
            case EXCLUIR_CONTA -> "Código para excluir sua conta" + de;
            case LOGIN -> "Seu código de acesso" + de;
        };
        String motivo = switch (finalidade) {
            case CRIAR_SENHA -> "Use este código para criar a sua senha no app.";
            case EXCLUIR_CONTA -> "Use este código para confirmar a exclusão da sua conta no app. A exclusão não tem volta.";
            case LOGIN -> "Use este código para entrar no app.";
        };
        String texto = motivo + "\n\nSeu código: " + codigo + "\n\nEle vale por " + VALIDADE.toMinutes()
                + " minutos e só pode ser usado uma vez. Se não foi você, ignore este e-mail.";
        String html = "<!doctype html><html><body style=\"font-family:sans-serif\"><p>" + motivo + "</p><p>Seu código: <b>" + codigo
                + "</b></p><p>Ele vale por " + VALIDADE.toMinutes() + " minutos e só pode ser usado uma vez. "
                + "Se não foi você, ignore este e-mail.</p></body></html>";
        var remetente = consultoria == null ? null : RemetenteDaConsultoria.de(consultoria);
        try {
            return new EnviadorDeEmail.Mensagem(usuario.getEmail(), assunto, texto, html,
                    remetente == null ? null : remetente.nomeRemetente(), remetente == null ? null : remetente.responderPara(),
                    remetente == null ? null : remetente.remetente());
        } catch (IllegalArgumentException semRemetente) {
            return new EnviadorDeEmail.Mensagem(usuario.getEmail(), assunto, texto, html);
        }
    }
}
