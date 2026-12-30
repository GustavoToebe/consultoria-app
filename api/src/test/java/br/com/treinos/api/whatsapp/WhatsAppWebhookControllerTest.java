package br.com.treinos.api.whatsapp;

import br.com.plataforma.comum.web.UnauthorizedException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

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
import static org.mockito.Mockito.when;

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
        when(webhook.maximoDoCorpo()).thenReturn(1024);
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

    @Test
    void assinaturaErradaNaoChegaATransacaoNemPrendeVaga() {
        when(webhook.maximoDoCorpo()).thenReturn(1024);
        doThrow(new UnauthorizedException("Assinatura inválida.", "ASSINATURA_INVALIDA")).when(webhook).conferir(any(), any());
        for (int i = 0; i <= WhatsAppWebhookController.CORPOS_AO_MESMO_TEMPO; i++) {
            assertThatThrownBy(this::chamar).isInstanceOf(UnauthorizedException.class);
        }
        verify(webhook, never()).receber(any());
    }
}
