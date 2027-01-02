package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ForcaDoOver;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * O andamento como fica no {@code jsonb} {@code geracao}. Enquanto escreve, guarda também a reserva de créditos e, se o post já
 * tinha conteúdo, o que ele era, para voltar se não der certo. A {@code forca} fica para o "Refazer" do mesmo post.
 */
record EstadoDaGeracao(Integer pagina, int paginas, int prontas, Long creditos, String codigo, UUID reserva, Anterior anterior,
                       ForcaDoOver forca) {

    record Anterior(List<Pagina> paginas, String legenda, List<String> hashtags, boolean escritoPorIa, Instant revisadoEm,
                    UUID revisadoPor, String textosDaIa) {
    }

    EstadoDaGeracao comAnterior(List<Pagina> paginas, String legenda) {
        var a = anterior;
        return new EstadoDaGeracao(pagina, this.paginas, prontas, creditos, codigo, reserva, new Anterior(paginas, legenda,
                a.hashtags(), a.escritoPorIa(), a.revisadoEm(), a.revisadoPor(), a.textosDaIa()), forca);
    }

    static EstadoDaGeracao inicio(Integer pagina, int paginas, UUID reserva, Anterior anterior, ForcaDoOver forca) {
        return new EstadoDaGeracao(pagina, paginas, 0, null, null, reserva, anterior, forca);
    }

    EstadoDaGeracao andando(int escritas) {
        return new EstadoDaGeracao(pagina, paginas, escritas, null, null, reserva, anterior, forca);
    }

    EstadoDaGeracao concluida(int escritas, long cobrado) {
        return new EstadoDaGeracao(pagina, paginas, escritas, cobrado, null, null, null, forca);
    }

    EstadoDaGeracao encerrada(int escritas, String motivo) {
        return new EstadoDaGeracao(pagina, paginas, escritas, null, motivo, null, null, forca);
    }
}
