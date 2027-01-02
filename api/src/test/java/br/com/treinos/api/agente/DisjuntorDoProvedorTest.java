package br.com.treinos.api.agente;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class DisjuntorDoProvedorTest {

    private Instant agora = Instant.parse("2027-01-02T12:00:00Z");

    private final Clock relogio = new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zona) {
            return this;
        }

        @Override
        public Instant instant() {
            return agora;
        }
    };

    private void passar(Duration tempo) {
        agora = agora.plus(tempo);
    }

    @Test
    void abreDepoisDeFalhasSeguidasLiberaUmTesteEFechaNoSucesso() {
        var d = new DisjuntorDoProvedor(new AgenteProperties(), relogio);
        for (int i = 0; i < 4; i++) d.falhou();
        assertThat(d.liberar()).isTrue();
        d.respondeu(); // um sucesso zera a conta: não são seguidas
        for (int i = 0; i < 4; i++) d.falhou();
        assertThat(d.liberar()).isTrue();
        d.falhou();
        assertThat(d.liberar()).isFalse();
        passar(Duration.ofSeconds(59));
        assertThat(d.liberar()).isFalse();
        passar(Duration.ofSeconds(1));
        assertThat(d.pausado()).isFalse(); // olhar não gasta o teste
        assertThat(d.liberar()).isTrue(); // a chamada de teste
        assertThat(d.liberar()).isFalse(); // só ela
        assertThat(d.pausado()).isTrue();
        // o teste que não teve resposta (sem crédito, parado) não trava: passado o minuto, outro pode tentar
        passar(Duration.ofMinutes(1));
        assertThat(d.liberar()).isTrue();
        d.respondeu();
        assertThat(d.liberar()).isTrue();
    }

    @Test
    void comZeroFicaDesligado() {
        var p = new AgenteProperties();
        p.setFalhasParaPausar(0);
        var d = new DisjuntorDoProvedor(p, relogio);
        for (int i = 0; i < 20; i++) d.falhou();
        assertThat(d.liberar()).isTrue();
    }
}
