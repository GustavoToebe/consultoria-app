package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.UsuariosDaAutenticacao;
import br.com.treinos.api.web.Emails;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * Entrega ao módulo de autenticação da plataforma o que ele precisa do usuário: achar pelo e-mail e dizer se ainda existe, está
 * ativo e em que versão de credenciais está ({@code credenciais_versao}, que sobe ao trocar a senha, o perfil ou o MFA e ao
 * desativar). O sujeito dos tokens é o id do usuário.
 */
@Component
public class UsuariosDoApp implements UsuariosDaAutenticacao {

    private final UsuarioRepository usuarios;

    public UsuariosDoApp(UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    /**
     * O login do app não passa mais por aqui: com várias contas por e-mail (V146) o {@code AuthService} confere a senha em cada uma.
     * Fica para o contrato do módulo, e só responde quando o e-mail tem uma conta com senha (com duas, não há uma só credencial).
     */
    @Override
    public Optional<Credencial> buscarPorLogin(String login) {
        // Conta sem senha (aluno que entra por código) nunca autentica por senha: o módulo faria BCrypt de um hash nulo.
        var contas = usuarios.buscarTodosPorEmail(Emails.normalizar(login)).stream().filter(Usuario::temSenha).toList();
        return contas.size() != 1 ? Optional.empty() : Optional.of(contas.get(0)).map(u ->
                new Credencial(u.getId().toString(), u.getSenhaHash(), u.isAtivo(), u.getCredenciaisVersao()));
    }

    @Override
    public Optional<Long> versaoDeCredenciais(String sujeito) {
        try {
            return usuarios.findById(UUID.fromString(sujeito)).filter(Usuario::isAtivo).map(Usuario::getCredenciaisVersao);
        } catch (IllegalArgumentException sujeitoQueNaoEUuid) {
            return Optional.empty();
        }
    }
}
