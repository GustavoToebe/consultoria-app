package br.com.treinos.api.auth;

import br.com.treinos.api.versao.BloqueioDoAndroid;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class ConfiguracaoPublicaControllerTest {

    @Test
    void devolveAVersaoMinimaDoDesktopConfigurada() {
        var controller = new ConfiguracaoPublicaController(mock(VerificacaoHumana.class), mock(CadastroTreinadorService.class),
                mock(OtpAlunoService.class), " 0.3.0 ", new BloqueioDoAndroid("", "", "", "https://exemplo.test/app.apk", ""));

        assertThat(controller.configuracao().getBody().desktopVersaoMinima()).isEqualTo("0.3.0");
        assertThat(controller.configuracao().getBody().androidApkUrl()).isEqualTo("https://exemplo.test/app.apk");
    }
}
