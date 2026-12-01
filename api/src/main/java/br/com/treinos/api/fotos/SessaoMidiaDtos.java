package br.com.treinos.api.fotos;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contrato da mídia do treino (plano de 30/11, D6). Nada aqui carrega nome de arquivo nem chave do objeto. */
public final class SessaoMidiaDtos {

    private SessaoMidiaDtos() {
    }

    /** Resposta do envio da foto. */
    public record MidiaCriada(UUID id, String tipo, int ordem, int tamanho) { }

    /** Uma mídia pronta (só {@code OK}) da sessão; também a resposta do {@code confirmar} do vídeo. */
    public record MidiaLinha(UUID id, String tipo, int ordem, int tamanho, Integer duracaoSegundos) { }

    public record MidiasResponse(List<MidiaLinha> midias) { }

    public record PedidoDeVideo(@NotNull Long tamanho, @NotNull @Size(max = 30) String contentType, @NotNull Integer duracaoSegundos) { }

    /** O cliente faz um PUT em {@code urlPut} com exatamente estes cabeçalhos e o arquivo inteiro (o tamanho declarado). */
    public record VideoIniciado(String urlPut, Map<String, String> cabecalhos, Instant expiraEm) { }

    /** Leitura curta do vídeo; nunca em log nem em cache. */
    public record LinkDoVideo(String url, Instant expiraEm) { }
}
