package br.com.treinos.api.alunos;

import br.com.treinos.api.alunos.dto.AlunoDtos.ConvitePublico;
import br.com.treinos.api.alunos.dto.AlunoDtos.ConviteResponse;
import br.com.treinos.api.auth.CodigoLoginEmailRepositorio;
import br.com.treinos.api.auth.RegrasSenha;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

/**
 * Convite do aluno: código de 10 caracteres sem letras ambíguas, válido por 7 dias, de uso único. O
 * banco guarda só o SHA-256; o código aparece uma vez, na resposta de quem gerou. Gerar outro invalida o anterior.
 * Os métodos públicos rodam com a consultoria do convite já no {@code TenantContext} ({@link ConvitePublicoService}).
 *
 * <p>Desde o acesso pelo e-mail (D4/D5, 04/12) o aluno já nasce com {@code Usuario} sem senha: o convite continua sendo a contingência
 * dele (e-mail desligado, ou o aluno quer outro e-mail) e, nessa conta, <b>define a primeira senha</b> e troca o e-mail se o aluno
 * escolher outro. Conta que já tem senha, ou desativada, não é convidável ({@code JA_TEM_ACESSO}).</p>
 */
@Service
public class ConviteService {

    static final String ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static final int TAMANHO = 10;
    private static final Duration VALIDADE = Duration.ofDays(7);
    static final String MENSAGEM_NAO_ENCONTRADO =
            "Convite não encontrado. Confira o código ou peça um novo ao seu treinador (cada convite novo cancela o anterior).";
    static final String MENSAGEM_EXPIRADO = "Este convite expirou. Peça um novo ao seu treinador.";
    static final String MENSAGEM_JA_USADO = "Este convite não vale mais: sua conta já tem senha. Entre por \"Já tenho conta\".";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final PasswordEncoder passwordEncoder;
    private final MarcaService marcas;
    private final CodigoLoginEmailRepositorio codigosDeLogin;
    private final String appUrl;

    public ConviteService(AlunoRepository alunos, UsuarioRepository usuarios, PasswordEncoder passwordEncoder,
                          MarcaService marcas, CodigoLoginEmailRepositorio codigosDeLogin,
                          @Value("${treinos.app-url}") String appUrl) {
        this.codigosDeLogin = codigosDeLogin;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.passwordEncoder = passwordEncoder;
        this.marcas = marcas;
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
    }

    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="ALUNO_CONVIDADO",entidade="ALUNO",resumo="Gerou um convite de aluno.")
    public ConviteResponse gerar(UUID alunoId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        Impedimento impedimento = impedimento(aluno);
        if (impedimento == Impedimento.ANONIMIZADO || impedimento == Impedimento.INATIVO) {
            throw new ConflictException("Aluno inativo. Reative para convidar.", "ALUNO_INATIVO");
        }
        if (impedimento == Impedimento.JA_TEM_ACESSO) {
            throw new ConflictException("Este aluno já tem acesso.", "ALUNO_COM_ACESSO");
        }
        return emitir(aluno);
    }

    /** O que impede convidar o aluno (rota individual e lote); o anonimizado também está inativo. */
    enum Impedimento { ANONIMIZADO, INATIVO, JA_TEM_ACESSO }

    /**
     * Nulo = pode convidar: aluno ativo sem conta, ou com conta ativa ainda sem senha (liberada pelo e-mail). Acesso desativado
     * (MANUAL) tem usuário inativo e a conta com senha já entra: os dois caem em {@code JA_TEM_ACESSO}.
     */
    Impedimento impedimento(Aluno aluno) {
        if (aluno.isAnonimizado()) {
            return Impedimento.ANONIMIZADO;
        }
        if (!aluno.isAtivo()) {
            return Impedimento.INATIVO;
        }
        return aluno.getUsuarioId() == null || contaSemSenha(aluno.getUsuarioId()) ? null : Impedimento.JA_TEM_ACESSO;
    }

    /** Conta ativa do aluno que só entra pelo código do e-mail: o convite ainda tem o que fazer (definir a senha). */
    private boolean contaSemSenha(UUID usuarioId) {
        return usuarios.findById(usuarioId).filter(u -> u.isAtivo() && !u.temSenha()).isPresent();
    }

    /** Gera ou renova o convite do aluno já travado e liberado por {@link #impedimento}: o código novo invalida o anterior. */
    ConviteResponse emitir(Aluno aluno) {
        String codigo = novoCodigo();
        Instant expiraEm = Instant.now().plus(VALIDADE);
        aluno.novoConvite(hash(codigo), expiraEm);
        alunos.saveAndFlush(aluno);
        return new ConviteResponse(codigo, appUrl + "/convite#codigo=" + URLEncoder.encode(codigo, StandardCharsets.UTF_8),
                expiraEm);
    }

    @Transactional(readOnly = true)
    public ConvitePublico ler(String conviteHash) {
        Aluno aluno = alunos.buscarPorConvite(conviteHash).orElseThrow(ConviteService::naoEncontrado);
        exigirUtilizavel(aluno);
        return new ConvitePublico(marcas.marcaSemLogin(aluno.getConsultoriaId()), primeiroNome(aluno.getNome()));
    }

    /**
     * Cria o usuário ALUNO (ou define a primeira senha da conta que o e-mail já liberou) e consome o convite na mesma transação, com
     * o aluno travado (uso único).
     */
    @Transactional
    public Usuario aceitar(String conviteHash, String email, String senha) {
        Aluno aluno = alunos.buscarPorConviteParaAlterar(conviteHash).orElseThrow(ConviteService::naoEncontrado);
        exigirUtilizavel(aluno);
        String normalizado = Emails.normalizar(email);
        RegrasSenha.validar(senha, normalizado);
        if (aluno.getUsuarioId() != null) {
            return definirSenhaDaConta(aluno, normalizado, passwordEncoder.encode(senha));
        }
        if (usuarios.existeEmailNaConsultoria(aluno.getConsultoriaId(), normalizado)) {
            throw emailEmUso();
        }
        Usuario novo = Usuario.aluno(aluno.getConsultoriaId(), aluno.getId(), normalizado, aluno.getNome(),
                passwordEncoder.encode(senha));
        novo.alterarTelefone(aluno.tirarTelefoneSemAcesso()); // o telefone guardado no cadastro passa ao usuário
        Usuario usuario;
        try {
            usuario = usuarios.saveAndFlush(novo);
        } catch (DataIntegrityViolationException corrida) {
            if (AlunoService.violouEmailDeUsuario(corrida)) throw emailEmUso();
            throw corrida;
        }
        aluno.ligarUsuario(usuario.getId());
        alunos.saveAndFlush(aluno);
        return usuario;
    }

    /** Conta já liberada pelo e-mail (sem senha): grava a primeira senha e, se o aluno escolheu outro e-mail, troca o de login. */
    private Usuario definirSenhaDaConta(Aluno aluno, String email, String hashDaSenha) {
        Usuario usuario = usuarios.buscarParaAlterar(aluno.getUsuarioId()).filter(u -> u.isAtivo() && !u.temSenha())
                .orElseThrow(ConviteService::invalido);
        if (!email.equals(Emails.normalizar(usuario.getEmail()))) {
            if (usuarios.existeEmailNaConsultoria(usuario.getConsultoriaId(), email)) {
                throw emailEmUso();
            }
            usuario.alterarEmail(email);
            codigosDeLogin.apagarDoUsuario(usuario.getId()); // código pedido para o e-mail antigo não vale no novo
        }
        usuario.trocarSenha(hashDaSenha);
        try {
            usuarios.saveAndFlush(usuario);
        } catch (DataIntegrityViolationException corrida) {
            if (AlunoService.violouEmailDeUsuario(corrida)) throw emailEmUso();
            throw corrida;
        }
        aluno.ligarUsuario(usuario.getId()); // consome o convite: o código não serve de novo
        alunos.saveAndFlush(aluno);
        return usuario;
    }

    public static String hash(String codigo) {
        return OpaqueTokenGenerator.hash(codigo == null ? "" : codigo.trim().toUpperCase(Locale.ROOT));
    }

    /**
     * Convite que não vale mais diz o porquê a quem tem o código (o próprio aluno): conta já com senha = já usado (entra pelo
     * login); vencido = expirou; o resto (aluno inativo, acesso desativado sem senha) fica no texto genérico.
     */
    private void exigirUtilizavel(Aluno a) {
        Usuario conta = a.getUsuarioId() == null ? null : usuarios.findById(a.getUsuarioId()).orElse(null);
        if (!a.isAtivo() || (conta != null && !conta.isAtivo())) {
            throw invalido(); // acesso desativado fica no genérico, mesmo com senha: o login também falharia
        }
        if (conta != null && conta.temSenha()) {
            throw new NaoEncontradoException(MENSAGEM_JA_USADO);
        }
        if (a.getConviteExpiraEm() == null || (a.getUsuarioId() != null && (conta == null || !conta.isAtivo()))) {
            throw invalido();
        }
        if (!a.getConviteExpiraEm().isAfter(Instant.now())) {
            throw new NaoEncontradoException(MENSAGEM_EXPIRADO);
        }
    }

    private static String novoCodigo() {
        StringBuilder codigo = new StringBuilder(TAMANHO);
        for (int i = 0; i < TAMANHO; i++) {
            codigo.append(ALFABETO.charAt(RANDOM.nextInt(ALFABETO.length())));
        }
        return codigo.toString();
    }

    private static String primeiroNome(String nome) {
        String limpo = nome.trim();
        int espaco = limpo.indexOf(' ');
        return espaco < 0 ? limpo : limpo.substring(0, espaco);
    }

    /**
     * Código que não está em aluno nenhum: digitado errado ou substituído por um convite mais novo (o anterior some do banco, então
     * os dois são indistinguíveis). Sempre 404 {@code NAO_ENCONTRADO}, como os demais motivos.
     */
    static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException(MENSAGEM_NAO_ENCONTRADO);
    }

    /** Não vale mais por um motivo que não cabe ao aluno (inativo, acesso desativado). */
    static NaoEncontradoException invalido() {
        return new NaoEncontradoException("Convite inválido ou expirado. Peça um novo ao seu treinador.");
    }

    private static ConflictException emailEmUso() {
        return new ConflictException("Este e-mail já tem uma conta.", "EMAIL_EM_USO");
    }
}
