package br.com.treinos.api.leitura;

import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.UUID;

/** {@code resultado} só em {@code PRONTA}; {@code erro} e {@code mensagem} só em {@code FALHOU}. */
public record LeituraDto(UUID id, Alvo alvo, Leitura.Estado estado, String etapa, String erro, String mensagem,
                         JsonNode resultado, Instant criadaEm) {
    @Override
    public String toString() {
        return "LeituraDto[" + id + ", " + alvo + ", " + estado + "]";
    }
}
