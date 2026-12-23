package br.com.treinos.api.leitura;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;

/**
 * No máximo N leituras da mesma consultoria ao mesmo tempo; as outras esperam na ordem de chegada (semáforo justo), numa
 * thread virtual, sem ocupar pool nenhum. A mesma fila serve a importação assistida e a leitura única.
 */
public final class FilaPorConsultoria {

    private final int vagas;
    // Um semáforo por consultoria que já leu algo desde a subida: cresce só com o número de consultorias.
    private final Map<UUID, Semaphore> filas = new ConcurrentHashMap<>();

    public FilaPorConsultoria(int vagas) {
        this.vagas = vagas;
    }

    /** Devolve a thread (interromper desiste da vez ou corta a leitura). */
    public Thread entrar(UUID consultoriaId, Runnable leitura) {
        Semaphore vez = filas.computeIfAbsent(consultoriaId, c -> new Semaphore(vagas, true));
        return Thread.startVirtualThread(() -> {
            try {
                vez.acquire();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
            try {
                leitura.run();
            } finally {
                vez.release();
            }
        });
    }
}
