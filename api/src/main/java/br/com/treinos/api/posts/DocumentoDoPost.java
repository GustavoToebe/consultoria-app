package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;

import java.util.List;
import java.util.UUID;

/**
 * Aparência e páginas do post, como ficam no {@code jsonb}. Espelho de {@code DocumentoDoPost} em {@code app/src/api/posts.ts}.
 * O que não vem assume o padrão (minimalista, página de texto, marca média, listas vazias).
 */
public record DocumentoDoPost(Estilo estilo, FormatoDaArte formato, FonteDaArte fonte, Cores cores, boolean comMarca,
                              TamanhoDaMarca tamanhoDaMarca, Autor autor, List<String> hashtags, List<Pagina> paginas) {

    public DocumentoDoPost {
        estilo = estilo == null ? Estilo.MINIMALISTA : estilo;
        tamanhoDaMarca = tamanhoDaMarca == null ? TamanhoDaMarca.MEDIA : tamanhoDaMarca;
        autor = autor == null ? new Autor("", "", null) : autor;
        hashtags = hashtags == null ? List.of() : hashtags;
    }

    DocumentoDoPost comPaginas(List<Pagina> outras) {
        return new DocumentoDoPost(estilo, formato, fonte, cores, comMarca, tamanhoDaMarca, autor, hashtags, outras);
    }

    /**
     * {@code TEXTO} é o "Post de texto": foto ou logo, nome e @, sem a marca no pé. No {@code NEON} o fundo é quase preto e o
     * texto claro, sejam quais forem as cores do post: o destaque vira o brilho. {@code MANCHETE}: título grande, marca no alto
     * e a seta para passar.
     */
    public enum Estilo { IMPACTO, ELEGANTE, MODERNO, NEON, MINIMALISTA, TEXTO, MANCHETE }

    public enum TipoDePagina { CAPA, TEXTO, LISTA, MITO_REALIDADE, COMPARACAO, FRASE, CHAMADA_FINAL, FEEDBACKS }

    public enum TamanhoDaMarca { PEQUENA, MEDIA, GRANDE, SO_NOME }

    /** {@code #RRGGBB}. */
    public record Cores(String fundo, String texto, String destaque) {
    }

    /** Quem assina o "Post de texto". Nome vazio = o da consultoria; {@code arroba} sem o "@"; {@code imagemId} é uma imagem do post. */
    public record Autor(String nome, String arroba, UUID imagemId) {
    }

    /** Uma das duas colunas da comparação e do Mito x Realidade. */
    public record Coluna(String titulo, List<String> itens) {
    }

    public enum Fundo { LISO, DESTAQUE, IMAGEM }

    /** Que parte da imagem fica quando ela não cabe inteira. */
    public enum Foco { CENTRO, CIMA, BAIXO, ESQUERDA, DIREITA }

    public enum Posicao { TOPO, MEIO, BASE }

    /**
     * O que sai na arte depende do tipo: {@code itens} na lista; {@code colunas} (nenhuma ou duas) na comparação e no Mito x
     * Realidade; {@code texto} nos demais; o título em todos. O que o tipo não desenha fica guardado, para trocar o tipo sem
     * perder. {@code imagemId} só com {@link Fundo#IMAGEM}; nula enquanto a imagem não foi escolhida. {@code origens}: as
     * atualizações de onde saiu texto de aluno que está na página; vazia no que a equipe escreveu ({@link FeedbackEmPostService}).
     * {@code origensDosItens}: a atualização de cada item, na mesma ordem (nula no que a equipe escreveu); vazia quando não se
     * sabe, e então quem retirar a autorização leva a página inteira.
     */
    public record Pagina(TipoDePagina tipo, String titulo, String texto, List<String> itens, List<Coluna> colunas,
                         String textoAlternativo, Fundo fundo, UUID imagemId, Foco foco, Posicao posicao, List<UUID> origens,
                         List<UUID> origensDosItens) {

        public Pagina {
            tipo = tipo == null ? TipoDePagina.TEXTO : tipo;
            itens = itens == null ? List.of() : itens;
            colunas = colunas == null ? List.of() : colunas;
            origens = origens == null ? List.of() : origens;
            origensDosItens = origensDosItens == null ? List.of() : origensDosItens;
        }
    }
}
