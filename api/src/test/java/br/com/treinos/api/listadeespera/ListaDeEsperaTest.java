package br.com.treinos.api.listadeespera;

import br.com.plataforma.comum.auth.EnvioDeEmailException;
import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentMatcher;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ListaDeEsperaTest {

    private static final String AVISO = "aviso@example.com";
    private static final String PESSOA = "pessoa@example.com";
    private static final String COMUNIDADE = "https://chat.whatsapp.com/ConviteFicticio123";
    private static final ListaDeEspera.Inscrito INSCRITO = new ListaDeEspera.Inscrito("Pessoa de Teste", PESSOA, "5545999999999", 3,
            null, null, null, null, null);

    private final ListaDeEsperaRepositorio repositorio = mock(ListaDeEsperaRepositorio.class);
    private final EnviadorDeEmail envio = mock(EnviadorDeEmail.class);
    private final LimiteTentativas limite = mock(LimiteTentativas.class);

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
            "'+595 21 123456', nulo",
            "'+351 912345678', nulo",
            "'', nulo"})
    void whatsappViraSoDigitosCom55(String bruto, String esperado) {
        assertThat(ListaDeEspera.whatsapp(bruto)).isEqualTo(esperado);
    }

    @Test
    void avisoSoSaiDentroDoTetoDiarioEOCadastroFicaGravadoMesmoAcimaDele() {
        when(repositorio.gravar(any(), anyString())).thenReturn(true);
        ListaDeEspera lista = lista(AVISO, COMUNIDADE);

        when(limite.listaDeEsperaAvisoCabe()).thenReturn(false);
        lista.gravar(INSCRITO);
        verify(repositorio).gravar(INSCRITO, ListaDeEspera.VERSAO_CONSENTIMENTO);
        verify(envio, after(300).never()).enviar(any());

        when(limite.listaDeEsperaAvisoCabe()).thenReturn(true);
        lista.gravar(INSCRITO);
        verify(envio, timeout(2000)).enviar(argThat(para(AVISO)));
    }

    @Test
    void confirmacaoTemTetoProprioEAcimaDeleOCadastroFicaGravadoEOAvisoSai() {
        when(repositorio.gravar(any(), anyString())).thenReturn(true);
        when(limite.listaDeEsperaAvisoCabe()).thenReturn(true);
        when(limite.listaDeEsperaConfirmacaoCabe()).thenReturn(false);
        lista(AVISO, COMUNIDADE).gravar(INSCRITO);
        verify(repositorio).gravar(INSCRITO, ListaDeEspera.VERSAO_CONSENTIMENTO);
        verify(envio, timeout(2000)).enviar(argThat(para(AVISO)));
        verify(envio, after(300).never()).enviar(argThat(para(PESSOA)));
    }

    @Test
    void confirmacaoSaiSemAvisoConfiguradoESemGastarOTetoDoAviso() {
        when(repositorio.gravar(any(), anyString())).thenReturn(true);
        when(limite.listaDeEsperaConfirmacaoCabe()).thenReturn(true);
        lista("", COMUNIDADE).gravar(INSCRITO);
        verify(envio, timeout(2000)).enviar(argThat(para(PESSOA)));
        verify(limite, never()).listaDeEsperaAvisoCabe();
    }

    @Test
    void falhaDeUmEnvioNaoImpedeOOutro() {
        when(repositorio.gravar(any(), anyString())).thenReturn(true);
        when(limite.listaDeEsperaAvisoCabe()).thenReturn(true);
        when(limite.listaDeEsperaConfirmacaoCabe()).thenReturn(true);
        doThrow(new EnvioDeEmailException("fora do ar")).when(envio).enviar(argThat(para(AVISO)));
        lista(AVISO, COMUNIDADE).gravar(INSCRITO);
        verify(envio, timeout(2000)).enviar(argThat(para(PESSOA)));

        EnviadorDeEmail outro = mock(EnviadorDeEmail.class);
        doThrow(new EnvioDeEmailException("fora do ar")).when(outro).enviar(argThat(para(PESSOA)));
        lista(AVISO, COMUNIDADE, outro).gravar(INSCRITO);
        verify(outro, timeout(2000)).enviar(argThat(para(AVISO)));
    }

    @Test
    void cadastroRepetidoNaoMandaNadaNemGastaTeto() {
        when(repositorio.gravar(any(), anyString())).thenReturn(false);
        lista(AVISO, COMUNIDADE).gravar(INSCRITO);
        verify(limite, never()).listaDeEsperaAvisoCabe();
        verify(limite, never()).listaDeEsperaConfirmacaoCabe();
        verify(envio, after(300).never()).enviar(any());
    }

    @Test
    void linkDaComunidadeConferidoNaSubidaSemRepetirOValor() {
        assertThat(ListaDeEspera.comunidade(null)).isEmpty();
        assertThat(ListaDeEspera.comunidade("  ")).isEmpty();
        assertThat(ListaDeEspera.comunidade(" " + COMUNIDADE + " ")).isEqualTo(COMUNIDADE);
        for (String errado : new String[]{"http://chat.whatsapp.com/Abc", "https://chat.whatsapp.com/", "https://chat.whatsapp.com.example/Abc",
                "https://wa.me/5545999999999", "https://chat.whatsapp.com/Abc def", "chat.whatsapp.com/Abc"}) {
            assertThatThrownBy(() -> lista(AVISO, errado)).as(errado).isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("TREINOS_LISTA_ESPERA_COMUNIDADE_URL").hasMessageNotContaining("Abc").hasMessageNotContaining("wa.me").hasMessageNotContaining("example");
        }
    }

    @Test
    void emailDeConfirmacaoTemSaudacaoBotaoLinhaDoGrupoERodape() {
        EnviadorDeEmail.Mensagem m = ConfirmacaoDaListaDeEspera.mensagem(PESSOA, "Ana Exemplo", COMUNIDADE);
        assertThat(m.para()).isEqualTo(PESSOA);
        assertThat(m.assunto()).isEqualTo("Você está na lista do Overtraining");
        assertThat(m.responderPara()).isEqualTo("contato@overtraining.app");
        assertThat(m.remetente()).as("remetente configurado do app").isNull();
        assertThat(m.html()).contains("Oi, Ana!").contains("Avisamos por e-mail assim que o cadastro de treinador abrir.")
                .contains("href=\"" + COMUNIDADE + "\"").contains("Entrar na comunidade no WhatsApp")
                .contains(ConfirmacaoDaListaDeEspera.GRUPO).contains("contato@overtraining.app")
                .contains("Para sair da lista, responda este e-mail ou escreva para contato@overtraining.app")
                .contains("bgcolor=\"#F2050B\"").doesNotContain("Exemplo").doesNotContain("gradient").doesNotContain("box-shadow");
        assertThat(m.texto()).contains("Oi, Ana!").contains("Entrar na comunidade no WhatsApp: " + COMUNIDADE)
                .contains(ConfirmacaoDaListaDeEspera.GRUPO).contains("Para sair da lista").doesNotContain("<");
    }

    @Test
    void semLinkOEmailSaiSemBotaoESemALinhaDoGrupo() {
        EnviadorDeEmail.Mensagem m = ConfirmacaoDaListaDeEspera.mensagem(PESSOA, "Ana Exemplo", "");
        assertThat(m.html()).contains("Oi, Ana!").doesNotContain("Entrar na comunidade").doesNotContain("chat.whatsapp")
                .doesNotContain(ConfirmacaoDaListaDeEspera.GRUPO).contains("Para sair da lista");
        assertThat(m.texto()).doesNotContain("Entrar na comunidade").doesNotContain(ConfirmacaoDaListaDeEspera.GRUPO);
    }

    @Test
    void nomeComHtmlEEscapadoELinkComAspasTambem() {
        EnviadorDeEmail.Mensagem m = ConfirmacaoDaListaDeEspera.mensagem(PESSOA, "<b>Fulano\"&'<i> da Silva",
                "https://chat.whatsapp.com/Abc?x=1&y=2");
        assertThat(m.html()).contains("Oi, &lt;b&gt;Fulano&quot;&amp;&#39;&lt;i&gt;!").doesNotContain("<b>Fulano")
                .contains("href=\"https://chat.whatsapp.com/Abc?x=1&amp;y=2\"");
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://golpe.example", "golpe.example", "alguem@example.com", "Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "   "})
    void primeiroNomeQueAparentaLinkOuEnormeViraSoOi(String nome) {
        assertThat(ConfirmacaoDaListaDeEspera.saudacao(nome)).isEqualTo("Oi!");
        assertThat(ConfirmacaoDaListaDeEspera.saudacao("  Ana   Exemplo ")).isEqualTo("Oi, Ana!");
    }

    @Test
    void controllerDevolveOLinkSoQuandoConfigurado() throws Exception {
        ListaDeEspera lista = mock(ListaDeEspera.class);
        ListaDeEsperaController controller = new ListaDeEsperaController(lista, limite, mock(VerificacaoHumana.class),
                JsonMapper.builder().build());
        String corpo = "{\"nome\":\"Ana Exemplo\",\"whatsapp\":\"45999999999\",\"email\":\"" + PESSOA
                + "\",\"alunos\":3,\"consentimento\":true,\"turnstileToken\":\"x\"}";

        when(lista.comunidadeUrl()).thenReturn(COMUNIDADE);
        ResponseEntity<Map<String, Object>> com = enviar(controller, corpo);
        assertThat(com.getStatusCode().value()).isEqualTo(201);
        assertThat(com.getBody()).isEqualTo(Map.of("ok", true, "comunidade", COMUNIDADE));

        when(lista.comunidadeUrl()).thenReturn("");
        assertThat(enviar(controller, corpo).getBody()).isEqualTo(Map.of("ok", true));

        // A isca não leva o link: sem Turnstile, nada de convite.
        when(lista.comunidadeUrl()).thenReturn(COMUNIDADE);
        assertThat(enviar(controller, corpo.replace("}", ",\"site\":\"x\"}")).getBody()).isEqualTo(Map.of("ok", true));
    }

    private static ResponseEntity<Map<String, Object>> enviar(ListaDeEsperaController controller, String corpo) throws Exception {
        byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
        MockHttpServletRequest http = new MockHttpServletRequest("POST", ListaDeEsperaController.CAMINHO);
        http.setContent(bytes);
        http.setRemoteAddr("203.0.113.99");
        return controller.inscrever(new ByteArrayInputStream(bytes), http);
    }

    private ListaDeEspera lista(String avisoPara, String comunidade) {
        return lista(avisoPara, comunidade, envio);
    }

    @SuppressWarnings("unchecked")
    private ListaDeEspera lista(String avisoPara, String comunidade, EnviadorDeEmail enviador) {
        ObjectProvider<EnviadorDeEmail> emails = mock(ObjectProvider.class);
        when(emails.getIfAvailable()).thenReturn(enviador);
        return new ListaDeEspera(repositorio, emails, avisoPara, limite, comunidade);
    }

    private static ArgumentMatcher<EnviadorDeEmail.Mensagem> para(String email) {
        return m -> m != null && email.equals(m.para());
    }
}
