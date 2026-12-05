package br.com.treinos.api.listadeespera;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.LimiteTentativas;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.ObjectProvider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ListaDeEsperaTest {

    @ParameterizedTest
    @CsvSource(nullValues = "nulo", value = {
            "'(45) 99999-9999', 5545999999999",
            "'+55 45 99999-9999', 5545999999999",
            "5545999999999, 5545999999999",
            "'(45) 3333-4444', 554533334444",
            "'(55) 99999-9999', 5555999999999",
            "'55 55 99999-9999', 5555999999999",
            "'(01) 99999-9999', nulo",
            "123, nulo",
            "'+1 202 555 0100 99', nulo",
            "'', nulo"})
    void whatsappViraSoDigitosCom55(String bruto, String esperado) {
        assertThat(ListaDeEspera.whatsapp(bruto)).isEqualTo(esperado);
    }

    @Test
    void avisoSoSaiDentroDoTetoDiarioEOCadastroFicaGravadoMesmoAcimaDele() {
        ListaDeEsperaRepositorio repositorio = mock(ListaDeEsperaRepositorio.class);
        when(repositorio.gravar(any(), anyString())).thenReturn(true);
        EnviadorDeEmail envio = mock(EnviadorDeEmail.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<EnviadorDeEmail> emails = mock(ObjectProvider.class);
        when(emails.getIfAvailable()).thenReturn(envio);
        LimiteTentativas limite = mock(LimiteTentativas.class);
        ListaDeEspera lista = new ListaDeEspera(repositorio, emails, "aviso@teste.local", limite);
        ListaDeEspera.Inscrito inscrito = new ListaDeEspera.Inscrito("Pessoa de Teste", "pessoa@teste.local", "5545999999999", 3,
                null, null, null, null, null);

        when(limite.listaDeEsperaAvisoCabe()).thenReturn(false);
        lista.gravar(inscrito);
        verify(repositorio).gravar(inscrito, ListaDeEspera.VERSAO_CONSENTIMENTO);
        verify(envio, after(300).never()).enviar(any());

        when(limite.listaDeEsperaAvisoCabe()).thenReturn(true);
        lista.gravar(inscrito);
        verify(envio, timeout(2000)).enviar(any());
    }

    @Test
    void cadastroRepetidoNaoGastaOTetoDeAvisos() {
        ListaDeEsperaRepositorio repositorio = mock(ListaDeEsperaRepositorio.class);
        when(repositorio.gravar(any(), anyString())).thenReturn(false);
        @SuppressWarnings("unchecked")
        ObjectProvider<EnviadorDeEmail> emails = mock(ObjectProvider.class);
        when(emails.getIfAvailable()).thenReturn(mock(EnviadorDeEmail.class));
        LimiteTentativas limite = mock(LimiteTentativas.class);
        new ListaDeEspera(repositorio, emails, "aviso@teste.local", limite).gravar(new ListaDeEspera.Inscrito("Pessoa de Teste",
                "pessoa@teste.local", "5545999999999", 3, null, null, null, null, null));
        verify(limite, never()).listaDeEsperaAvisoCabe();
    }
}
