package br.com.treinos.api.posts;

import br.com.treinos.api.posts.PostDtos.Situacao;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Quem pode escrever no post enquanto a IA trabalha. */
class PostEditorialTest {

    @Test
    void tentativaQuePassouDoPrazoNaoEscreveMais() {
        PostEditorial post = new PostEditorial();
        Instant marca = post.comecarGeracao(UUID.randomUUID(), "{}");
        assertThat(post.daTentativa(marca)).isTrue();

        Instant velha = marca.minus(PostEditorial.PRAZO_DA_GERACAO).minus(1, ChronoUnit.MINUTES);
        ReflectionTestUtils.setField(post, "geracaoEm", velha);
        assertThat(post.situacao()).isEqualTo(Situacao.FALHOU);
        assertThat(post.daTentativa(velha)).isFalse();
        assertThat(post.pendente(velha)).isTrue();
    }
}
