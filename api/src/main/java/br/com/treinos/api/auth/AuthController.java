package br.com.treinos.api.auth;

import br.com.plataforma.comum.seguranca.login.LimiteLoginException;
import br.com.plataforma.comum.web.UnauthorizedException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.dto.CadastroTreinadorRequest;
import br.com.treinos.api.auth.dto.ConfirmarCadastroRequest;
import br.com.treinos.api.auth.dto.ConsultarCadastroRequest;
import br.com.treinos.api.auth.dto.EscolhaDeContaDtos.EscolhaResponse;
import br.com.treinos.api.auth.dto.EscolhaDeContaDtos.EscolherRequest;
import br.com.treinos.api.auth.dto.EsqueciSenhaRequest;
import br.com.treinos.api.auth.dto.LoginRequest;
import br.com.treinos.api.auth.dto.LoginResponse;
import br.com.treinos.api.auth.dto.OtpDtos.SolicitarRequest;
import br.com.treinos.api.auth.dto.OtpDtos.VerificarRequest;
import br.com.treinos.api.auth.dto.RedefinirSenhaRequest;
import br.com.treinos.api.auth.dto.RefreshRequest;
import br.com.treinos.api.security.DestinoCliente;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Rotas públicas de sessão. Web recebe o refresh em cookie HttpOnly; nativo (header
 * {@code X-Treinos-Cliente: nativo}) recebe no corpo. O limite de tentativas do login é do módulo de autenticação (roda
 * antes do BCrypt); cadastro e refresh têm o limite por IP do app ({@link LimiteTentativas}). Login, cadastro e
 * "esqueci a senha" começam pela verificação humana ({@link VerificacaoHumana}), antes de tudo o mais; o refresh não. O cadastro
 * de treinador é pedido + confirmação pelo link do e-mail ({@link CadastroTreinadorService}); fechado, as três rotas dão 404. O aluno
 * também entra pelo código de 6 dígitos no e-mail ({@link OtpAlunoService}): pedido com verificação humana e limite por IP, que avisa
 * na hora se o e-mail não tem acesso ou passou dos limites (05/12), e verificação com o limite de login do módulo (429 {@code LOGIN_LIMITADO}).
 */
@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;
    private final CadastroTreinadorService cadastroTreinador;
    private final LimiteTentativas limite;
    private final SessaoHttp sessaoHttp;
    private final Auditoria auditoria;
    private final RedefinicaoSenhaService redefinicao;
    private final VerificacaoHumana verificacao;
    private final OtpAlunoService otp;
    private final br.com.treinos.api.integracao.SuporteService suporte;

    /** Corpo fixo do pedido de cadastro: o mesmo para e-mail novo, existente, com convite da Central ou limitado. */
    public record CadastroAceito(boolean aceito) {
    }

    private static final CadastroAceito ACEITO = new CadastroAceito(true);

    public AuthController(AuthService authService, CadastroTreinadorService cadastroTreinador,
                          LimiteTentativas limite, SessaoHttp sessaoHttp, Auditoria auditoria,
                          RedefinicaoSenhaService redefinicao, VerificacaoHumana verificacao, OtpAlunoService otp,
                          br.com.treinos.api.integracao.SuporteService suporte) {
        this.suporte = suporte;
        this.otp = otp;
        this.verificacao = verificacao;
        this.redefinicao = redefinicao;
        this.auditoria = auditoria;
        this.authService = authService;
        this.cadastroTreinador = cadastroTreinador;
        this.limite = limite;
        this.sessaoHttp = sessaoHttp;
    }

    /**
     * {@link LoginResponse} quando a senha bate em uma conta; {@link EscolhaResponse} (sem sessão nem cookie) quando bate em mais de
     * uma (V146), e a pessoa termina em {@code /auth/login/escolher}.
     */
    @PostMapping("/login")
    public Object login(@RequestBody @Valid LoginRequest request, HttpServletRequest http, HttpServletResponse resposta) {
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        DestinoCliente cliente = DestinoCliente.de(http);
        AuthService.Entrada entrada;
        try {
            entrada = authService.entrar(request.email(), request.senha(), request.publico(), request.codigoMfa(),
                    request.novaSenha(), http.getRemoteAddr());
        } catch (LimiteLoginException bloqueado) {
            // Só a tentativa que cruza o limite vira auditoria; as demais da janela só recebem o 429.
            if (bloqueado.primeiroBloqueio()) {
                auditoria.bloqueioLogin(request.email());
            }
            resposta.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(bloqueado.segundos()));
            throw bloqueado;
        }
        return responder(entrada, cliente, resposta);
    }

    /**
     * Escolha da conta depois da senha ou do código: a mesma resposta do login de uma conta (inclusive 401 {@code MFA_NECESSARIO} e
     * {@code TROCA_DE_SENHA_NECESSARIA}, que não gastam o token). Token inválido, vencido, usado ou conta fora dele: 401
     * {@code ESCOLHA_INVALIDA}. Sem verificação humana: o token só existe depois do login que passou por ela.
     */
    @PostMapping("/login/escolher")
    public LoginResponse escolher(@RequestBody @Valid EscolherRequest request, HttpServletRequest http, HttpServletResponse resposta) {
        DestinoCliente cliente = DestinoCliente.de(http);
        AuthService.Sessao sessao;
        try {
            sessao = authService.escolher(request.token(), request.usuarioId(), request.codigoMfa(), request.novaSenha(),
                    http.getRemoteAddr());
        } catch (LimiteLoginException bloqueado) {
            resposta.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(bloqueado.segundos()));
            throw bloqueado;
        }
        return sessaoHttp.responder(sessao, cliente, resposta);
    }

    private Object responder(AuthService.Entrada entrada, DestinoCliente cliente, HttpServletResponse resposta) {
        if (entrada instanceof AuthService.Escolha escolha) {
            return new EscolhaResponse(escolha);
        }
        return sessaoHttp.responder((AuthService.Sessao) entrada, cliente, resposta);
    }

    /**
     * Avisa na hora (05/12): 202 {@code {"aceito":true}} quando o código foi gravado e o envio despachado (o e-mail sai depois, e o provedor pode falhar sem mudar a resposta); 404 {@code OTP_EMAIL_SEM_ACESSO} para e-mail sem
     * aluno que possa entrar, 429 {@code LOGIN_LIMITADO} com {@code Retry-After} nos limites e 503 {@code CODIGO_INDISPONIVEL} sem e-mail
     * de verdade. A verificação humana e o limite por IP vêm antes de tudo.
     */
    @PostMapping("/otp/solicitar")
    public ResponseEntity<CadastroAceito> solicitarOtp(@RequestBody @Valid SolicitarRequest request, HttpServletRequest http) {
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        limite.otp(http.getRemoteAddr());
        otp.solicitarEntrada(request.email(), http.getRemoteAddr());
        return ResponseEntity.accepted().body(ACEITO);
    }

    /**
     * Entra com o código: a resposta é a do login com senha, inclusive a {@link EscolhaResponse} quando o código vale para mais de
     * uma conta de aluno do e-mail. Código errado, vencido, usado ou de outra conta: o mesmo 401.
     */
    @PostMapping("/otp/verificar")
    public Object verificarOtp(@RequestBody @Valid VerificarRequest request, HttpServletRequest http, HttpServletResponse resposta) {
        DestinoCliente cliente = DestinoCliente.de(http);
        AuthService.Entrada entrada;
        try {
            entrada = otp.entrar(request.email(), request.codigo(), http.getRemoteAddr());
        } catch (LimiteLoginException bloqueado) {
            if (bloqueado.primeiroBloqueio()) {
                auditoria.bloqueioLogin(request.email());
            }
            resposta.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(bloqueado.segundos()));
            throw bloqueado;
        }
        return responder(entrada, cliente, resposta);
    }

    /** Sempre 202 com o mesmo corpo: o link só sai para e-mail sem conta e sem convite da Central, dentro dos limites. */
    @PostMapping("/cadastro-treinador")
    public ResponseEntity<CadastroAceito> cadastroTreinador(@RequestBody @Valid CadastroTreinadorRequest request,
                                                            HttpServletRequest http) {
        // Fechado (o padrão): 404 antes de tudo, sem dizer se o e-mail existe nem gastar verificação humana.
        exigirCadastroAberto();
        if (!cadastroTreinador.emailDisponivel()) {
            throw new CadastroIndisponivelException();
        }
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        limite.cadastro(http.getRemoteAddr());
        cadastroTreinador.solicitar(request);
        return ResponseEntity.accepted().body(ACEITO);
    }

    /** O que a tela do link mostra antes de criar a conta. */
    public record CadastroDoLink(String nome) {
        @Override
        public String toString() {
            return "CadastroDoLink[***]";
        }
    }

    @PostMapping("/cadastro-treinador/consultar")
    public CadastroDoLink consultarCadastro(@RequestBody @Valid ConsultarCadastroRequest request, HttpServletRequest http) {
        exigirCadastroAberto();
        limite.consultaDeCadastro(http.getRemoteAddr());
        return new CadastroDoLink(cadastroTreinador.nomeDoPedido(request.codigo()));
    }

    /** Abre a sessão como o cadastro direto abria. Sem verificação humana: quem tem o link já provou o e-mail. */
    @PostMapping("/cadastro-treinador/confirmar")
    public LoginResponse confirmarCadastro(@RequestBody @Valid ConfirmarCadastroRequest request,
                                           HttpServletRequest http, HttpServletResponse resposta) {
        exigirCadastroAberto();
        limite.confirmacaoDeCadastro(http.getRemoteAddr());
        DestinoCliente cliente = DestinoCliente.de(http);
        return sessaoHttp.responder(cadastroTreinador.confirmar(request.codigo(), request.senha(), request.versaoTermos()), cliente, resposta);
    }

    private void exigirCadastroAberto() {
        if (!cadastroTreinador.aberto()) {
            throw new NaoEncontradoException("Cadastro de treinador fechado.");
        }
    }

    @PostMapping("/refresh")
    public LoginResponse refresh(@RequestBody(required = false) @Valid RefreshRequest corpo,
                                 HttpServletRequest http, HttpServletResponse resposta) {
        limite.refresh(http.getRemoteAddr());
        DestinoCliente cliente = DestinoCliente.de(http);
        String bruto = sessaoHttp.refreshDoCliente(cliente, corpo == null ? null : corpo.refreshToken(), http)
                .orElseThrow(() -> new UnauthorizedException("Sessão inválida ou expirada. Entre de novo.", "SESSAO_EXPIRADA"));
        return sessaoHttp.responder(authService.renovar(bruto, http.getRemoteAddr()), cliente, resposta);
    }

    /** Sempre 202, exista a conta ou não; o e-mail só sai se existir. Limite por IP e por e-mail é do módulo (429 + Retry-After). */
    @PostMapping("/esqueci-senha")
    public ResponseEntity<Void> esqueciSenha(@RequestBody @Valid EsqueciSenhaRequest request, HttpServletRequest http,
                                             HttpServletResponse resposta) {
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        try {
            redefinicao.solicitar(request.email(), http.getRemoteAddr());
        } catch (LimiteLoginException limitado) {
            resposta.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(limitado.segundos()));
            throw limitado;
        }
        return ResponseEntity.accepted().build();
    }

    /** Não abre sessão: a pessoa entra com a senha nova (todas as sessões antigas caem). Com MFA ativo pede {@code codigoMfa}. */
    @PostMapping("/redefinir-senha")
    public ResponseEntity<Void> redefinirSenha(@RequestBody @Valid RedefinirSenhaRequest request, HttpServletRequest http,
                                               HttpServletResponse resposta) {
        try {
            redefinicao.redefinir(request.token(), request.novaSenha(), request.codigoMfa(), http.getRemoteAddr());
        } catch (LimiteLoginException limitado) {
            resposta.setHeader(HttpHeaders.RETRY_AFTER, Long.toString(limitado.segundos()));
            throw limitado;
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody(required = false) @Valid RefreshRequest corpo,
                                       HttpServletRequest http, HttpServletResponse resposta) {
        DestinoCliente cliente = DestinoCliente.de(http);
        authService.sair(sessaoHttp.refreshDoCliente(cliente, corpo == null ? null : corpo.refreshToken(), http).orElse(null));
        sessaoHttp.limpar(cliente, resposta);
        return ResponseEntity.noContent().build();
    }

    /** Código do link de suporte da Central, só no corpo (nunca no caminho). */
    public record TrocaDeSuporte(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 100) String codigo) {
        @Override
        public String toString() {
            return "TrocaDeSuporte[]";
        }
    }

    /**
     * Contrato v1, 5.4: troca o código de uso único que a Central entregou ao operador pelo JWT de suporte do app (30 minutos,
     * sem refresh: nenhum cookie nem refresh no corpo, para web e nativo). Limite por IP; código inválido, usado ou vencido: 404.
     */
    @PostMapping("/suporte/trocar")
    public ResponseEntity<LoginResponse> trocarSuporte(@RequestBody @Valid TrocaDeSuporte request, HttpServletRequest http) {
        limite.suporte(http.getRemoteAddr());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(suporte.trocar(request.codigo()));
    }

    /** "Sair" do modo suporte: encerra a sessão no servidor (o token deixa de valer) e audita. Só a sessão de suporte chega aqui. */
    @PostMapping("/suporte/sair")
    @PreAuthorize("hasAuthority('SUPORTE')")
    public ResponseEntity<Void> sairDoSuporte(@AuthenticationPrincipal UsuarioAutenticado eu) {
        suporte.encerrar(eu);
        return ResponseEntity.noContent().build();
    }
}
