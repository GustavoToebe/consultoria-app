package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.retorno.RetornoProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class FerramentasDeModulosTest {

    @AfterEach
    void limpar() {
        SecurityContextHolder.clearContext();
    }

    private static boolean concluidos(boolean retornoLigado) {
        return new FerramentasDeModulos(null, null, null, null, null, null, null, null, null, null, null, null,
                new RetornoProperties(retornoLigado)).ferramentas().stream()
                .filter(f -> f.nome().equals("ver_treinos_concluidos")).findFirst().orElseThrow().permitida().getAsBoolean();
    }

    @Test
    void treinosConcluidosSomemComOConcluirTreinoDesligado() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                List.of(new SimpleGrantedAuthority("PERM_REGISTRO_LER"), new SimpleGrantedAuthority("PERM_ALUNO_LER"))));
        assertThat(concluidos(true)).isTrue();
        assertThat(concluidos(false)).isFalse();
    }
}
