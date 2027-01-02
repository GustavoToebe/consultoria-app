package br.com.treinos.api.conversas;

import org.junit.jupiter.api.Test;
import org.mockito.stubbing.Answer;
import org.springframework.scheduling.annotation.Scheduled;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** As duas filas das conversas falam com a Meta: rodam fora da thread única dos jobs e uma rodada não começa sobre a outra. */
class FilasForaDaThreadDosJobsTest {

    @Test
    void envioForaDaThreadDosJobsEUmaRodadaPorVez() throws Exception {
        FilaDasConversas fila = mock(FilaDasConversas.class);
        var job = new ConversasDaFila(new ConversasProperties(false, "", "", false, "", ""), fila, null, null, null, null, null, null, null,
                null, null, null, null, null, true, null, List.of(), null, null);
        Presa presa = new Presa();
        doAnswer(presa).when(fila).apagarEventosVencidos();

        umaPorVez(ConversasDaFila.class, job::rodarAgendado, presa);
    }

    @Test
    void midiaForaDaThreadDosJobsEUmaRodadaPorVez() throws Exception {
        BucketDeMidia bucket = mock(BucketDeMidia.class);
        var job = new MidiaDaFila(null, null, null, null, null, null, null, null, null, bucket, null, null, true);
        Presa presa = new Presa();
        when(bucket.ligado()).thenAnswer(chamada -> {
            presa.answer(chamada);
            return false;
        });

        umaPorVez(MidiaDaFila.class, job::rodarAgendado, presa);
    }

    private static void umaPorVez(Class<?> tipo, Runnable agendado, Presa presa) throws Exception {
        // Com threads virtuais o fixedDelay roda na thread única do agendador; só o cron sai dela.
        Scheduled quando = tipo.getDeclaredMethod("rodarAgendado").getAnnotation(Scheduled.class);
        assertThat(quando.cron()).isNotBlank();

        Thread primeira = Thread.ofVirtual().start(agendado);
        assertThat(presa.entrou.await(5, TimeUnit.SECONDS)).isTrue();
        agendado.run(); // a hora seguinte chega com a anterior presa
        assertThat(presa.rodadas).hasValue(1);

        presa.solta.countDown();
        primeira.join(5_000);
        agendado.run(); // a anterior acabou em erro: a próxima roda
        assertThat(presa.rodadas).hasValue(2);
    }

    /** Só a primeira rodada fica presa, e termina em erro. */
    private static final class Presa implements Answer<Object> {
        private final CountDownLatch entrou = new CountDownLatch(1);
        private final CountDownLatch solta = new CountDownLatch(1);
        private final AtomicInteger rodadas = new AtomicInteger();

        @Override
        public Object answer(org.mockito.invocation.InvocationOnMock chamada) throws InterruptedException {
            if (rodadas.incrementAndGet() == 1) {
                entrou.countDown();
                solta.await(5, TimeUnit.SECONDS);
                throw new IllegalStateException("falha de mentira");
            }
            return null;
        }
    }
}
