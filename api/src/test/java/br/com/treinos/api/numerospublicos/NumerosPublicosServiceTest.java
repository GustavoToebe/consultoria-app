package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.numerospublicos.NumerosPublicosRepositorio.Numeros;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class NumerosPublicosServiceTest {

    private final NumerosPublicosRepositorio repositorio = mock(NumerosPublicosRepositorio.class);
    private final NumerosPublicosService service = new NumerosPublicosService(repositorio, List.of());
    private final Instant agora = Instant.parse("2027-01-02T12:00:00Z");

    @Test
    void guardaPor10MinutosEDepoisConsultaDeNovo() {
        when(repositorio.contar(List.of())).thenReturn(new Numeros(1, 2), new Numeros(3, 4));
        assertThat(service.atuais(agora)).isEqualTo(new Numeros(1, 2));
        assertThat(service.atuais(agora.plusSeconds(599))).isEqualTo(new Numeros(1, 2));
        assertThat(service.atuais(agora.plusSeconds(600))).isEqualTo(new Numeros(3, 4));
    }

    @Test
    void falhaSobeSemZeroNemValorVencidoENaoFicaGuardada() {
        when(repositorio.contar(List.of())).thenReturn(new Numeros(1, 2)).thenThrow(new IllegalStateException("banco fora"))
                .thenReturn(new Numeros(3, 4));
        service.atuais(agora);
        assertThatThrownBy(() -> service.atuais(agora.plusSeconds(600))).isInstanceOf(IllegalStateException.class);
        assertThat(service.atuais(agora.plusSeconds(601))).isEqualTo(new Numeros(3, 4));
    }
}
