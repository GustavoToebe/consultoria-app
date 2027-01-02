package br.com.treinos.api.posts;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class FeedbackEmPostCopiasTest {

    @Test
    void balaoDeOutroAlunoOuDaEquipeNaoViraCopiaQuandoAPaginaSaiInteira() {
        UUID aluna = UUID.randomUUID();
        var pagina = new DocumentoDoPost.Pagina(null, null, null,
                List.of("o treino me fez muito bem", "dormi melhor a semana toda", "recado escrito pela equipe"),
                null, null, null, null, null, null, null, Arrays.asList(aluna, UUID.randomUUID(), null));
        var vazia = new DocumentoDoPost.Pagina(null, null, null, null, null, null, null, null, null, null, null, null);
        Set<String> sairam = new HashSet<>();
        FeedbackEmPostService.lembrarOQueSaiu(sairam, List.of(pagina), List.of(vazia), Set.of(aluna));
        assertThat(sairam).containsExactly("o treino me fez muito bem");
    }

    @Test
    void pedacoCurtoSoSaiDoTituloDaPaginaDeOndeOBalaoSaiu() {
        Set<String> sairam = Set.of("rendi mais este mês no treino de pernas");
        assertThat(FeedbackEmPostService.tituloSemCopia("Rendi mais", sairam, true)).isEmpty();
        assertThat(FeedbackEmPostService.tituloSemCopia("Treino de pernas", sairam, false)).isEqualTo("Treino de pernas");
    }
}
