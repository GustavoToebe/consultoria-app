package br.com.treinos.api.whatsapp;

import br.com.plataforma.comum.web.UnauthorizedException;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** A rota anônima do webhook: corpos ao mesmo tempo limitados e nada de transação sem a assinatura conferida. */
class WhatsAppWebhookControllerTest {

    private final WhatsAppWebhookService webhook = mock(WhatsAppWebhookService.class);
    private final WhatsAppWebhookController controller = new WhatsAppWebhookController(webhook);

    private void chamar() throws Exception {
        MockHttpServletRequest pedido = new MockHttpServletRequest();
        pedido.setContent(new byte[] {'{', '}'});
        controller.receber("sha256=ficticia", pedido);
    }

    @Test
    void semVagaResponde503EAVagaVolta() throws Exception {
        int vagas = WhatsAppWebhookController.CORPOS_AO_MESMO_TEMPO;
        CountDownLatch dentro = new CountDownLatch(vagas);
        CountDownLatch soltar = new CountDownLatch(1);
        doAnswer(c -> {
            dentro.countDown();
            assertThat(soltar.await(10, TimeUnit.SECONDS)).isTrue();
            return null;
        }).when(webhook).receber(any());
        try (var linhas = Executors.newFixedThreadPool(vagas)) {
            for (int i = 0; i < vagas; i++) {
                linhas.execute(() -> {
                    try {
                        chamar();
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                });
            }
            assertThat(dentro.await(10, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(this::chamar).isInstanceOf(WhatsAppIndisponivelException.class);
            soltar.countDown();
        }
        chamar();
        verify(webhook, times(vagas + 1)).receber(any());
    }

    /** Um corpo que entrega {@code primeiro} bytes e depois só pinga quando o teste deixa. */
    private static MockHttpServletRequest lento(int primeiro, CountDownLatch lendo, CountDownLatch soltar) {
        return new MockHttpServletRequest() {
            @Override
            public ServletInputStream getInputStream() {
                return new ServletInputStream() {
                    private int enviados;

                    @Override
                    public int read() {
                        if (enviados < primeiro) {
                            enviados++;
                            return ' ';
                        }
                        lendo.countDown();
                        try {
                            return soltar.await(10, TimeUnit.SECONDS) ? -1 : ' ';
                        } catch (InterruptedException e) {
                            throw new IllegalStateException(e);
                        }
                    }

                    @Override
                    public int read(byte[] destino, int de, int quantos) {
                        if (enviados < primeiro) {
                            int n = Math.min(quantos, primeiro - enviados);
                            enviados += n;
                            return n;
                        }
                        int b = read();
                        if (b < 0) {
                            return -1;
                        }
                        destino[de] = (byte) b;
                        return 1;
                    }

                    @Override
                    public boolean isFinished() {
                        return false;
                    }

                    @Override
                    public boolean isReady() {
                        return true;
                    }

                    @Override
                    public void setReadListener(ReadListener ouvinte) {
                        throw new UnsupportedOperationException();
                    }
                };
            }
        };
    }

    @Test
    void conexoesLentasNaoTravamOsAvisosDaMeta() throws Exception {
        int vagas = WhatsAppWebhookController.CORPOS_AO_MESMO_TEMPO;
        for (int primeiro : new int[] {1, 200 * 1024}) {
            CountDownLatch lendo = new CountDownLatch(vagas);
            CountDownLatch soltar = new CountDownLatch(1);
            try (var linhas = Executors.newCachedThreadPool()) {
                for (int i = 0; i < vagas; i++) {
                    linhas.execute(() -> {
                        try {
                            controller.receber("sha256=ficticia", lento(primeiro, lendo, soltar));
                        } catch (Exception e) {
                            throw new IllegalStateException(e);
                        }
                    });
                }
                assertThat(lendo.await(10, TimeUnit.SECONDS)).isTrue();
                try {
                    chamar();
                } finally {
                    soltar.countDown();
                }
            }
        }
    }

    @Test
    void corpoGrandeQuePingaAlemDoPrazoCaiELiberaAVaga() throws Exception {
        controller.prazoDaLeitura = Duration.ZERO;
        CountDownLatch solto = new CountDownLatch(0);
        byte[] grande = new byte[200 * 1024];
        MockHttpServletRequest pedido = new MockHttpServletRequest();
        pedido.setContent(grande);
        for (int i = 0; i <= WhatsAppWebhookController.CORPOS_GRANDES_AO_MESMO_TEMPO; i++) {
            assertThatThrownBy(() -> controller.receber("sha256=ficticia", lento(grande.length, solto, solto)))
                    .isInstanceOf(WhatsAppIndisponivelException.class);
        }
        controller.prazoDaLeitura = Duration.ofSeconds(10);
        controller.receber("sha256=ficticia", pedido);
        verify(webhook).receber(any());
    }

    @Test
    void assinaturaErradaNaoChegaATransacaoNemPrendeVaga() {
        doThrow(new UnauthorizedException("Assinatura inválida.", "ASSINATURA_INVALIDA")).when(webhook).conferir(any(), any());
        for (int i = 0; i <= WhatsAppWebhookController.CORPOS_AO_MESMO_TEMPO; i++) {
            assertThatThrownBy(this::chamar).isInstanceOf(UnauthorizedException.class);
        }
        verify(webhook, never()).receber(any());
    }
}
