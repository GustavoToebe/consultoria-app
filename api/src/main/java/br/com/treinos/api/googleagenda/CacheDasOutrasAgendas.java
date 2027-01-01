package br.com.treinos.api.googleagenda;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * O que veio das outras agendas, só em memória e por pouco tempo: nada disso vai ao banco. Quem lê confere antes, no banco, se a
 * opção continua ligada, então o que sobrar aqui nunca é entregue depois de desligar.
 */
@Component
class CacheDasOutrasAgendas {

    static final Duration VALIDADE = Duration.ofSeconds(60);
    private static final int MAXIMO = 500;

    private record Chave(UUID conexaoId, String pedido) { }

    private record Guardado(Instant ate, Object valor) {
        @Override
        public String toString() {
            return "Guardado[***]";
        }
    }

    private final Map<Chave, Guardado> itens = new ConcurrentHashMap<>();

    <T> T ler(UUID conexaoId, String pedido, Class<T> tipo) {
        Guardado g = itens.get(new Chave(conexaoId, pedido));
        return g == null || g.ate().isBefore(Instant.now()) ? null : tipo.cast(g.valor());
    }

    void guardar(UUID conexaoId, String pedido, Object valor) {
        // shortcut: cheio, esvazia tudo; com centenas de pessoas ao mesmo tempo, trocar por um cache com despejo.
        if (itens.size() >= MAXIMO) {
            itens.clear();
        }
        itens.put(new Chave(conexaoId, pedido), new Guardado(Instant.now().plus(VALIDADE), valor));
    }

    void esquecer(UUID conexaoId) {
        itens.keySet().removeIf(chave -> chave.conexaoId().equals(conexaoId));
    }

    /** Há algo desta conexão em memória? Só para os testes. */
    boolean temAlgo(UUID conexaoId) {
        return itens.keySet().stream().anyMatch(chave -> chave.conexaoId().equals(conexaoId));
    }

    @Scheduled(cron = "30 * * * * *")
    void limpar() {
        Instant agora = Instant.now();
        itens.values().removeIf(g -> g.ate().isBefore(agora));
    }
}
