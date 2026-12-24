package br.com.treinos.api.agente.ferramentas;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class EnderecoNaRespostaTest {

    @Test
    void logradouroComNumeroSaiDoTextoQueVaiAoProvedor() {
        for (String endereco : new String[] {"Rua das Flores, 123", "Av. Brasil nº 45", "travessa Fictícia, n. 7", "R. Um, 10"}) {
            assertThat(FerramentasDeDadosSensiveis.semEndereco("Treino perto de casa, na " + endereco + ", de manhã."))
                    .contains("[ENDERECO_EXTRAIDO]", "de manhã").doesNotContain(endereco);
        }
    }

    @Test
    void relatoDeTreinoNaRuaContinuaInteiro() {
        for (String relato : new String[] {"Corro na rua, 5 km por dia.", "Pedalo na estrada, 2 vezes na semana.",
                "Dor ao correr na rua há 3 meses.", "Praça perto, 30 min de caminhada."}) {
            assertThat(FerramentasDeDadosSensiveis.semEndereco(relato)).isEqualTo(relato);
        }
    }
}
