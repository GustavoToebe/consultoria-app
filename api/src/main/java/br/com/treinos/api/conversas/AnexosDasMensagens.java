package br.com.treinos.api.conversas;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Ponto de encaixe da mídia (T-003): o anexo de cada mensagem da página. Hoje nenhuma tem. */
@Component
public class AnexosDasMensagens {

    public record Midia(String tipoMime, long bytes, String nome) {
        @Override
        public String toString() {
            return "Midia[" + tipoMime + "]";
        }
    }

    Map<UUID, Midia> de(List<Mensagem> mensagens) {
        return Map.of();
    }
}
