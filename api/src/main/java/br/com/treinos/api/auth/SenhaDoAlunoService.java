package br.com.treinos.api.auth;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.CodigoLoginEmailRepositorio.Finalidade;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;

/**
 * "Criar senha" do aluno que entra só com o código do e-mail (D15): pede um código de finalidade {@code CRIAR_SENHA} e, com ele,
 * grava a primeira senha ({@link RegrasSenha}). Quem já tem senha usa "Trocar senha" ({@code PUT /eu/senha}) e aqui recebe 409
 * {@code SENHA_JA_DEFINIDA}. Criar derruba as outras sessões (a versão das credenciais sobe) e devolve uma sessão nova, como a troca.
 * Sem transação no topo: o código errado precisa ficar contado ({@link OtpAlunoService}) e a sessão nova sai depois do commit.
 */
@Service
public class SenhaDoAlunoService {

    private final OtpAlunoService otp;
    private final UsuarioRepository usuarios;
    private final PasswordEncoder senhas;
    private final Auditoria auditoria;
    private final AuthService auth;
    private final TransactionTemplate transacao;

    public SenhaDoAlunoService(OtpAlunoService otp, UsuarioRepository usuarios, PasswordEncoder senhas, Auditoria auditoria,
                               AuthService auth, PlatformTransactionManager transacoes) {
        this.otp = otp;
        this.usuarios = usuarios;
        this.senhas = senhas;
        this.auditoria = auditoria;
        this.auth = auth;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Manda o código para criar a senha (ou não, passado dos limites do e-mail: quem chama responde o mesmo 202). */
    public void solicitarCodigo(UUID usuarioId) {
        exigirSemSenha(buscar(usuarioId));
        otp.solicitarParaSessao(usuarioId, Finalidade.CRIAR_SENHA);
    }

    /** A senha nova e o código; os limites de IP e conta do login valem aqui (quem lança é {@code AuthService.limitarTrocaDeSenha}). */
    public AuthService.Sessao criar(UUID usuarioId, String codigo, String senhaNova, String ip) {
        auth.limitarTrocaDeSenha(usuarioId, ip);
        Usuario usuario = buscar(usuarioId);
        exigirSemSenha(usuario);
        // Antes de gastar o código: senha fraca não queima o código que a pessoa acabou de receber.
        RegrasSenha.validar(senhaNova, usuario.getEmail());
        otp.conferirDaSessao(usuarioId, Finalidade.CRIAR_SENHA, codigo);
        long versao = transacao.execute(status -> {
            Usuario travado = usuarios.buscarParaAlterar(usuarioId)
                    .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
            exigirSemSenha(travado);
            travado.trocarSenha(senhas.encode(senhaNova));
            usuarios.saveAndFlush(travado);
            auditoria.registrarEvento("SENHA_ALTERADA", "USUARIO", travado.getId(), "Criou a própria senha.");
            return travado.getCredenciaisVersao();
        });
        return auth.reabrirSessao(usuarioId, versao, ip);
    }

    private Usuario buscar(UUID usuarioId) {
        return usuarios.findById(usuarioId).filter(u -> u.getPapel() == Papel.ALUNO)
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }

    private static void exigirSemSenha(Usuario usuario) {
        if (usuario.temSenha()) {
            throw new ConflictException("Você já tem senha. Use \"Trocar senha\".", "SENHA_JA_DEFINIDA");
        }
    }
}
