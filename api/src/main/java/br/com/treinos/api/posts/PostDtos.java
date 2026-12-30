package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ForcaDoOver;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Corpos das rotas do editor de posts. */
public final class PostDtos {

    private PostDtos() {
    }

    /** {@code versao}: ausente ao criar, obrigatória ao salvar. */
    public record PostRequest(String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento, Long versao) {
    }

    /** {@code alertas} só em post escrito pela IA. {@code geracao} nula: nunca pediram texto à IA para este post. */
    public record PostResponse(UUID id, String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento,
                               Instant atualizadoEm, long versao, Geracao geracao, boolean escritoPorIa, Instant revisadoEm,
                               List<Alerta> alertas) {
    }

    /** Cartão da lista: {@code capa} é o documento só com a primeira página. */
    public record PostResumo(UUID id, String titulo, int paginas, DocumentoDoPost capa, Instant atualizadoEm, long versao) {
    }

    /** "Usar este estilo em tudo": um dos cinco estilos (o "Post de texto" não). */
    public record EstiloPadraoRequest(String estilo) {
    }

    public record ImagemResponse(UUID id) {
    }

    public enum Situacao { GERANDO, CONCLUIDA, FALHOU, RECUSADA }

    /**
     * O andamento da escrita com IA. {@code pagina}: a que está sendo refeita (índice a partir de 0), nula no post inteiro;
     * {@code paginas}: quantas foram pedidas; {@code prontas}: quantas já estão no documento; {@code creditos}: o cobrado, ao
     * concluir; {@code codigo} e {@code mensagem}: só quando não deu certo, e nada foi cobrado; {@code forca}: a deste post.
     */
    public record Geracao(Situacao situacao, UUID chave, Integer pagina, int paginas, int prontas, Long creditos, String codigo,
                          String mensagem, ForcaDoOver forca) {
    }

    /**
     * {@code chave}: uma por pedido da tela; repetir a mesma não cobra de novo. {@code versao}: a do post, que o texto da IA vai
     * alterar; {@code forca}: só quando a pessoa trocou neste post (nula = a da consultoria).
     */
    public record GerarRequest(UUID chave, Long versao, String ideia, String objetivo, String publico, Integer paginas,
                               String forca) {
    }

    /** {@code forca} nula: a do post. */
    public record RefazerRequest(UUID chave, Long versao, String forca) {
    }

    /** "Conferi": a pessoa leu a versão que está vendo. */
    public record RevisarRequest(Long versao) {
    }

    public enum TipoDeAlerta { NUMERO, SAUDE }

    /**
     * Trecho para a pessoa conferir. {@code pagina} nula: legenda ou hashtags. {@code campo}: {@code titulo}, {@code texto},
     * {@code itens[0]}, {@code colunas[1].itens[0]}, {@code colunas[0].titulo}, {@code textoAlternativo}, {@code legenda} ou
     * {@code hashtags[0]}. {@code bloqueia}: número que a IA escreveu sem fonte; o download espera editar ou tirar.
     */
    public record Alerta(Integer pagina, String campo, TipoDeAlerta tipo, String trecho, boolean bloqueia) {
    }

    public enum CategoriaDeTema { TREINO, ALIMENTACAO, ROTINA, MERCADO }

    /**
     * Um assunto de hoje, com a fonte. {@code link}: sempre {@code https}, um dos que a busca devolveu. {@code dataDaFonte}: a da
     * página, nula quando a busca não diz.
     */
    public record Tema(String titulo, String resumo, CategoriaDeTema categoria, String link, LocalDate dataDaFonte) {
    }

    /**
     * Os últimos temas guardados. {@code data}: o dia deles em Brasília; {@code atualizadoEm}: quando foram buscados. {@code temas}:
     * até 8; vazia (sem data) = não há nenhum guardado e a tela mostra as sugestões fixas.
     */
    public record TemasResponse(LocalDate data, Instant atualizadoEm, List<Tema> temas) {
    }

    /** Antes de gastar: faixa de créditos de um pedido, quanto a consultoria ainda tem e a força da conta. */
    public record ConsumoResponse(long minimo, long maximo, long disponivel, ForcaDoOver forca) {
    }
}
