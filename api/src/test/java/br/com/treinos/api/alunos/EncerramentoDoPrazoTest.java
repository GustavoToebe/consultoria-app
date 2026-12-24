package br.com.treinos.api.alunos;

import br.com.treinos.api.alunos.PoliticaDeAcesso.Encerramento;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class EncerramentoDoPrazoTest {

    private static LocalDate d(int dia) {
        return LocalDate.of(2026, 11, dia);
    }

    @Test
    void comecaDepoisDoUltimoDiaETerminaNaVesperaDoContrato() {
        assertThat(PoliticaDeAcesso.encerramento(d(10), d(1), null, d(20))).isEqualTo(new Encerramento(d(11), null));
        assertThat(PoliticaDeAcesso.encerramento(d(10), d(1), d(15), d(20))).isEqualTo(new Encerramento(d(11), d(14)));
        // Prazo posto já no passado: o aluno entrou até o dia em que ele foi definido.
        assertThat(PoliticaDeAcesso.encerramento(d(10), d(18), null, d(20))).isEqualTo(new Encerramento(d(18), null));
    }

    @Test
    void prazoAindaValendoOuTrocadoPeloContratoAntesDeVencerNaoEncerra() {
        assertThat(PoliticaDeAcesso.encerramento(d(20), d(1), null, d(20))).isNull();
        assertThat(PoliticaDeAcesso.encerramento(d(10), d(1), d(5), d(20))).isNull();
    }
}
