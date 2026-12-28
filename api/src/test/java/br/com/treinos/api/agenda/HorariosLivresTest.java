package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.HorariosLivres.Ocupado;
import br.com.treinos.api.agenda.ReservaDtos.Excecao;
import br.com.treinos.api.agenda.ReservaDtos.Janela;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class HorariosLivresTest {

    private static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
    /** Segunda-feira, 07:00 em Brasília. */
    private static final Instant AGORA = Instant.parse("2027-03-01T10:00:00Z");
    private static final List<Janela> SEGUNDA = List.of(new Janela(1, LocalTime.of(8, 0), LocalTime.of(12, 0)));

    private static List<Instant> calcular(List<Excecao> excecoes, int intervalo, int antecedencia, int dias, List<Ocupado> ocupados) {
        return HorariosLivres.calcular(FUSO, SEGUNDA, excecoes, 60, intervalo, antecedencia, dias, AGORA, ocupados);
    }

    private static Instant h(String horaUtc) {
        return Instant.parse("2027-03-01T" + horaUtc + ":00Z");
    }

    @Test
    void oferece_um_inicio_a_cada_duracao_mais_intervalo_dentro_da_janela() {
        assertThat(calcular(List.of(), 0, 0, 1, List.of())).containsExactly(h("11:00"), h("12:00"), h("13:00"), h("14:00"));
        assertThat(calcular(List.of(), 30, 0, 1, List.of())).containsExactly(h("11:00"), h("12:30"), h("14:00"));
    }

    @Test
    void respeita_antecedencia_excecoes_e_o_alcance_em_dias() {
        assertThat(calcular(List.of(), 0, 3, 1, List.of())).containsExactly(h("13:00"), h("14:00"));
        assertThat(calcular(List.of(new Excecao(LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 1))), 0, 0, 1, List.of())).isEmpty();
        assertThat(calcular(List.of(), 0, 0, 7, List.of())).hasSize(8);
    }

    @Test
    void ocupado_tira_o_que_encosta_e_o_intervalo_vale_como_folga() {
        var ocupado = List.of(new Ocupado(h("12:00"), h("12:30")));
        assertThat(calcular(List.of(), 0, 0, 1, ocupado)).containsExactly(h("11:00"), h("13:00"), h("14:00"));
        // Com 30 min de folga, o das 11:00 UTC (termina 12:00) e o das 12:30 (começa ao fim do ocupado) também saem.
        assertThat(calcular(List.of(), 30, 0, 1, ocupado)).containsExactly(h("14:00"));
    }
}
