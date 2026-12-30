package br.com.treinos.api.conversas;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

/** Corpos e respostas da mídia. Nome, legenda e endereço nunca saem em {@code toString}. */
public final class MidiaDtos {

    private MidiaDtos() {
    }

    public record EnviarMidiaRequest(@NotNull UUID idDoAparelho, @NotNull @Size(max = 150) String tipoMime, @NotNull Long bytes,
                                     @Size(max = 300) String nome, @Size(max = 1024) String legenda) {
        @Override
        public String toString() {
            return "EnviarMidiaRequest[...]";
        }
    }

    /** {@code urlDeEnvio}: PUT do arquivo com o {@code Content-Type} pedido; nula = este envio já foi concluído. */
    public record EnvioIniciado(UUID mensagemId, String urlDeEnvio) {
        @Override
        public String toString() {
            return "EnvioIniciado[" + mensagemId + "]";
        }
    }

    public record LinkDeMidia(String url, Instant expiraEm) {
        @Override
        public String toString() {
            return "LinkDeMidia[...]";
        }
    }
}
