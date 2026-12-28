package br.com.treinos.api.arte;

import br.com.treinos.api.web.MuitasRequisicoesException;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Cada desenho segura bitmaps grandes e um processador: até dois por vez na API inteira, somando a exportação de posts e a
 * comparação de fotos (como o {@code REDUZINDO} do mural). Quem chama já fechou a transação: a espera não prende conexão do banco.
 */
public final class VagaDeDesenho {

    public static final Semaphore DESENHANDO = new Semaphore(Math.clamp(Runtime.getRuntime().availableProcessors() - 1, 1, 2), true);
    private static final int ESPERA_EM_SEGUNDOS = 2;

    private VagaDeDesenho() {
    }

    /** @throws MuitasRequisicoesException 429 {@code DESENHO_OCUPADO} sem vaga depois da espera curta */
    public static <T> T comVaga(Supplier<T> desenho) {
        boolean vaga = false;
        try {
            vaga = DESENHANDO.tryAcquire(ESPERA_EM_SEGUNDOS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (!vaga) {
            throw new MuitasRequisicoesException(ESPERA_EM_SEGUNDOS, "Muitas imagens sendo preparadas agora. Tente de novo em instantes.",
                    "DESENHO_OCUPADO");
        }
        try {
            return desenho.get();
        } finally {
            DESENHANDO.release();
        }
    }
}
