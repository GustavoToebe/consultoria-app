package br.com.treinos.api.importacao.assistida.ia;

import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

class LeituraDeFichaTest {

    /** Texto de documento é dado de fora: linha enorme fica de fora e nenhuma linha trava a leitura. */
    @Test
    void linhaEnormeEIgnoradaENenhumaTravaALeitura() {
        String texto = "medidas ".repeat(20_000) + "\nFuma? " + "a".repeat(5_000)
                + "\nCintura" + " ".repeat(4_200) + "x\nPergunta?" + " ".repeat(4_200)
                + "\nCintura: 80 cm\nTem lesão? Não\n";

        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
            assertThat(LeituraDeFicha.anamnese(texto)).singleElement().satisfies(r -> {
                assertThat(r.pergunta()).isEqualTo("Tem lesão?");
                assertThat(r.resposta()).isEqualTo("Não");
            });
            assertThat(LeituraDeFicha.avaliacoes(texto)).singleElement()
                    .satisfies(a -> assertThat(a.medidas()).containsOnlyKeys("cintura"));
        });
    }
}
