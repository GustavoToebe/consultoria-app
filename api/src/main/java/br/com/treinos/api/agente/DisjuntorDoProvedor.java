package br.com.treinos.api.agente;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/**
 * Provedor fora do ar: depois de falhas passageiras seguidas ({@code treinos.agente.falhas-para-pausar}) o Over para de chamá-lo
 * por um minuto, sem reservar crédito; passado o minuto, uma mensagem de teste passa e, se o provedor responder, tudo volta.
 * Quem conta é o cliente ({@link ClienteClaudeAgente}); o envio pergunta ({@link #pausado}) antes da reserva e só gasta a chamada de
 * teste ({@link #liberar}) quando já vai chamar.
 * shortcut: em memória e por instância da API (hoje é uma), e vale para todas as consultorias porque a chave é uma só.
 */
@Component
public class DisjuntorDoProvedor {

    static final Duration PAUSA = Duration.ofMinutes(1);

    private final AgenteProperties propriedades;
    private final Clock relogio;
    private int falhas;
    private Instant abertoAte;

    @Autowired
    public DisjuntorDoProvedor(AgenteProperties propriedades) {
        this(propriedades, Clock.systemUTC());
    }

    DisjuntorDoProvedor(AgenteProperties propriedades, Clock relogio) {
        this.propriedades = propriedades;
        this.relogio = relogio;
    }

    /** Só olha, sem gastar a chamada de teste. */
    public synchronized boolean pausado() {
        return abertoAte != null && relogio.instant().isBefore(abertoAte);
    }

    /** Falso = pausado. Quando o minuto passa, só o primeiro pedido vira o teste: o prazo já anda mais um minuto. */
    public synchronized boolean liberar() {
        if (abertoAte == null) return true;
        Instant agora = relogio.instant();
        if (agora.isBefore(abertoAte)) return false;
        abertoAte = agora.plus(PAUSA);
        return true;
    }

    public synchronized void falhou() {
        int limite = propriedades.getFalhasParaPausar();
        if (limite > 0 && ++falhas >= limite) abertoAte = relogio.instant().plus(PAUSA);
    }

    public synchronized void respondeu() {
        falhas = 0;
        abertoAte = null;
    }
}
