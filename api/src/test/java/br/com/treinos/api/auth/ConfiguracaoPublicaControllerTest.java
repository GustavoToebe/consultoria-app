package br.com.treinos.api.auth;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class ConfiguracaoPublicaControllerTest {

    @Test
    void devolveAVersaoMinimaDoDesktopConfigurada() {
        var controller = new ConfiguracaoPublicaController(mock(VerificacaoHumana.class), mock(CadastroTreinadorService.class),
                mock(OtpAlunoService.class), " 0.3.0 ");

        assertThat(controller.configuracao().getBody().desktopVersaoMinima()).isEqualTo("0.3.0");
    }
}
