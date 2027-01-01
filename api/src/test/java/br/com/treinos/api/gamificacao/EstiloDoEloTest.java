package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import org.junit.jupiter.api.Test;

import java.util.EnumSet;
import java.util.List;
import java.util.Set;

import static br.com.treinos.api.gamificacao.regras.EstiloDoElo.ANILHAS;
import static br.com.treinos.api.gamificacao.regras.EstiloDoElo.CINTURAO;
import static br.com.treinos.api.gamificacao.regras.EstiloDoElo.HALTER;
import static br.com.treinos.api.gamificacao.regras.EstiloDoElo.KETTLEBELL;
import static br.com.treinos.api.gamificacao.regras.EstiloDoElo.LAPIDADO;
import static org.assertj.core.api.Assertions.assertThat;

class EstiloDoEloTest {

    @Test
    void estiloDesligadoVoltaAoLapidadoSemPerderAEscolha() {
        assertThat(EstiloDoElo.efetivo(HALTER, Set.of())).isEqualTo(HALTER);
        assertThat(EstiloDoElo.efetivo(HALTER, Set.of(HALTER))).isEqualTo(LAPIDADO);
        assertThat(EstiloDoElo.efetivo(null, Set.of())).isEqualTo(LAPIDADO);
    }

    @Test
    void liberadosSaemNaOrdemDoCatalogoComOLapidadoSempre() {
        assertThat(EstiloDoElo.liberados(Set.of())).containsExactly(LAPIDADO, ANILHAS, HALTER, KETTLEBELL, CINTURAO);
        assertThat(EstiloDoElo.liberados(EnumSet.allOf(EstiloDoElo.class))).containsExactly(LAPIDADO);
        assertThat(EstiloDoElo.desligados(List.of(CINTURAO, HALTER))).containsExactly(ANILHAS, KETTLEBELL);
        assertThat(EstiloDoElo.desligados(List.of())).doesNotContain(LAPIDADO).hasSize(4);
    }
}
