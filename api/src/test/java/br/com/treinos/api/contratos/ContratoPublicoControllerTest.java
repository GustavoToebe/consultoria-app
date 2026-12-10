package br.com.treinos.api.contratos;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.contratos.ContratoDtos.AbrirContratoPublicoRequest;
import br.com.treinos.api.contratos.ContratoDtos.PaginaContratoPublicoRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Baldes da página pública do contrato: ler as páginas do PDF não gasta o balde de consultar, abrir e assinar. */
class ContratoPublicoControllerTest {

    private static final String IP = "203.0.113.7";
    private static final String CODIGO = "A".repeat(24);
    private static final String CPF = "123.456.789-09";

    private final ContratoPublicoService service = mock(ContratoPublicoService.class);
    private final LimiteTentativas limite = mock(LimiteTentativas.class);
    private final ContratoPublicoController controller = new ContratoPublicoController(service, limite);

    @Test
    void paginasDoPdfContamSoNoBaldeDasPaginas() {
        when(service.paginaPdf(anyString(), anyString(), anyInt(), anyString())).thenReturn(new byte[]{1});
        MockHttpServletRequest http = new MockHttpServletRequest();
        http.setRemoteAddr(IP);

        for (int pagina = 1; pagina <= 40; pagina++) {
            assertThat(controller.pagina(new PaginaContratoPublicoRequest(CODIGO, CPF, pagina), http).getStatusCode().value())
                    .isEqualTo(200);
        }

        verify(limite, times(40)).contratoPagina(IP);
        verify(limite, never()).contratoPublico(any());
    }

    @Test
    void abrirContinuaNoBaldeDaPaginaPublicaSemTocarNoDasPaginas() {
        MockHttpServletRequest http = new MockHttpServletRequest();
        http.setRemoteAddr(IP);

        controller.abrir(new AbrirContratoPublicoRequest(CODIGO, CPF), http);

        verify(limite).contratoPublico(IP);
        verify(limite, never()).contratoPagina(any());
    }
}
