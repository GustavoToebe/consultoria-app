package br.com.treinos.api.posts;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Corpos das rotas do editor de posts. */
public final class PostDtos {

    private PostDtos() {
    }

    /** {@code versao}: ausente ao criar, obrigatória ao salvar. */
    public record PostRequest(String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento, Long versao) {
    }

    public record PostResponse(UUID id, String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento,
                               Instant atualizadoEm, long versao) {
    }

    /** Cartão da lista: {@code capa} é o documento só com a primeira página. */
    public record PostResumo(UUID id, String titulo, int paginas, DocumentoDoPost capa, Instant atualizadoEm, long versao) {
    }

    public record ImagemResponse(UUID id) {
    }

    /** {@code chave}: uma por pedido da tela; repetir a mesma devolve o mesmo resultado sem cobrar. */
    public record GerarRequest(UUID chave, String ideia, String objetivo, String publico, Integer paginas) {
    }

    /** Sugestão de texto para a pessoa revisar; nada é gravado no post. */
    public record TextoGerado(List<PaginaGerada> paginas, String legenda) {
    }

    public record PaginaGerada(String titulo, String texto, String textoAlternativo) {
    }

    public record GerarResponse(TextoGerado sugestao, long creditos) {
    }

    /** Antes de gastar: faixa de créditos de um pedido e quanto a consultoria ainda tem. */
    public record ConsumoResponse(long minimo, long maximo, long disponivel) {
    }
}
