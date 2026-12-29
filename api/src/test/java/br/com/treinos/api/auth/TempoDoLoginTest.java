package br.com.treinos.api.auth;

import br.com.plataforma.comum.seguranca.login.LimiteLogin;
import br.com.plataforma.comum.web.UnauthorizedException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** O login confere no mínimo dois hashes: o tempo da senha errada não diz se o e-mail tem 0, 1 ou 2 contas (V146). */
class TempoDoLoginTest {

    @ParameterizedTest
    @CsvSource({"0,2", "1,2", "2,2", "3,3"})
    void senhaErradaConfereNoMinimoDoisHashes(int contas, int bcrypts) {
        UsuarioRepository usuarios = mock(UsuarioRepository.class);
        PasswordEncoder senhas = mock(PasswordEncoder.class);
        when(senhas.encode(anyString())).thenReturn("hash-falso");
        String email = "contas-" + contas + "@exemplo.test";
        when(usuarios.buscarTodosPorEmail(email)).thenReturn(IntStream.range(0, contas)
                .mapToObj(i -> Usuario.treinador(UUID.randomUUID(), email, "Treinador Fictício", "hash-" + i)).toList());
        AuthService auth = new AuthService(usuarios, null, null, senhas, null, null, null, null, null, null, null, null, null, null,
                mock(LimiteLogin.class), null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null);

        assertThatThrownBy(() -> auth.entrar(email, "senha-errada-123", null, null, "203.0.113.9"))
                .isInstanceOf(UnauthorizedException.class);
        verify(senhas, times(bcrypts)).matches(any(), any());
    }
}
