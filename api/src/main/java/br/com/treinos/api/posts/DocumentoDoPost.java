package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;

import java.util.List;
import java.util.UUID;

/** Aparência e páginas do post, como ficam no {@code jsonb}. Espelho de {@code DocumentoDoPost} em {@code app/src/dominio/post.ts}. */
public record DocumentoDoPost(FormatoDaArte formato, FonteDaArte fonte, Cores cores, boolean comMarca, List<Pagina> paginas) {

    /** {@code #RRGGBB}. */
    public record Cores(String fundo, String texto, String destaque) {
    }

    public enum Fundo { LISO, DESTAQUE, IMAGEM }

    /** Que parte da imagem fica quando ela não cabe inteira. */
    public enum Foco { CENTRO, CIMA, BAIXO, ESQUERDA, DIREITA }

    public enum Posicao { TOPO, MEIO, BASE }

    /** {@code imagemId} só com {@link Fundo#IMAGEM}; nula enquanto a imagem não foi escolhida. */
    public record Pagina(String titulo, String texto, String textoAlternativo, Fundo fundo, UUID imagemId, Foco foco, Posicao posicao) {
    }
}
