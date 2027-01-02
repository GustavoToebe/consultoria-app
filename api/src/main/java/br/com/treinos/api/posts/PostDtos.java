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

    /**
     * {@code versao}: ausente ao criar, obrigatória ao salvar. {@code trechoConferido}: quem salva confirma que o texto de aluno
     * não fala de saúde, medicação ou exame nem o identifica; exigido só quando o post ganha uma origem.
     */
    public record PostRequest(String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento, Long versao,
                              Boolean trechoConferido) {
    }

    /**
     * {@code alertas} só em post escrito pela IA. {@code geracao} nula: nunca pediram texto à IA para este post.
     * {@code feedbackSemAutorizacao}: há texto de aluno que hoje não pode ser usado; não baixa nem salva com ele;
     * falso para quem não lê todas as páginas. {@code paginasEscondidas}: índices das que saíram em branco por isso.
     */
    public record PostResponse(UUID id, String titulo, String objetivo, String publico, String legenda, DocumentoDoPost documento,
                               Instant atualizadoEm, long versao, Geracao geracao, boolean escritoPorIa, Instant revisadoEm,
                               List<Alerta> alertas, boolean feedbackSemAutorizacao, List<Integer> paginasEscondidas) {
    }

    /** Cartão da lista: {@code capa} é o documento só com a primeira página. */
    public record PostResumo(UUID id, String titulo, int paginas, DocumentoDoPost capa, Instant atualizadoEm, long versao) {
    }

    /** "Usar este estilo em tudo": um dos estilos (o "Post de texto" não). */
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

    /**
     * "Ajustar com o Over" o texto colado. {@code chave}: uma por texto; repetir não cobra de novo. {@code paginas}: as do post
     * para onde o texto vai, só para recusar post de feedback.
     */
    public record AjusteRequest(UUID chave, String texto, List<PaginaDoAjuste> paginas) {

        @Override
        public String toString() {
            return "AjusteRequest[chave=" + chave + "]";
        }
    }

    public record PaginaDoAjuste(DocumentoDoPost.TipoDePagina tipo, List<UUID> origens) {
    }

    /** O texto proposto, para a pessoa comparar com o dela. Nada é gravado. */
    public record AjusteResponse(String texto, long creditos) {

        @Override
        public String toString() {
            return "AjusteResponse[creditos=" + creditos + "]";
        }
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

    public enum OrigemEmAlta { EQUIPE, YOUTUBE }

    public enum RedeEmAlta { YOUTUBE, INSTAGRAM, TIKTOK }

    /**
     * Um item do "Em alta". {@code porQue} e {@code comoAdaptar}: textos nossos. No {@code YOUTUBE}, {@code titulo}, {@code canal} e
     * {@code data} são os do vídeo, como a API devolveu; no {@code EQUIPE}, {@code data} é o dia da escolha e {@code canal} é nulo.
     */
    public record ItemEmAlta(OrigemEmAlta origem, RedeEmAlta rede, String titulo, String porQue, String comoAdaptar, String link,
                             String canal, LocalDate data) {
    }

    /** Os da equipe primeiro. {@code data} e {@code atualizadoEm}: os da busca no YouTube; nulos sem vídeo na lista. */
    public record EmAltaResponse(LocalDate data, Instant atualizadoEm, List<ItemEmAlta> itens) {
    }

    /**
     * Antes de gastar em "Trazer um link ou print": o previsto de cada caminho e o saldo. {@code leImagem} falso = a leitura de
     * imagem está desligada no servidor.
     */
    public record PrevisaoDaReferencia(long creditosDoPrint, long creditosDoLink, long disponivel, boolean leImagem) {
    }

    /** O que a IA entendeu do print ou da notícia, com as palavras dela, para a pessoa conferir antes de escrever o post. */
    public record ReferenciaResponse(String resumo, long creditos) {

        @Override
        public String toString() {
            return "ReferenciaResponse[creditos=" + creditos + "]";
        }
    }

    /** Antes de gastar em "Ensinar com os seus posts": {@code maximo} é o teto deste envio. */
    public record PrevisaoDoAprendizado(long minimo, long maximo, long disponivel, boolean leImagem) {
    }

    /**
     * O que a IA achou nos posts, sem rótulo, para a pessoa editar. Nada está gravado. {@code creditos}: o cobrado.
     */
    public record Aprendizado(List<String> jeitoDeFalar, List<String> assuntos, List<String> formatos, List<String> evitar,
                              long creditos) {

        @Override
        public String toString() {
            return "Aprendizado[creditos=" + creditos + "]";
        }
    }
}
