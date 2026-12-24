package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.TextoDaArte;
import br.com.treinos.api.posts.DocumentoDoPost.Cores;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.Posicao;

import java.util.ArrayList;
import java.util.List;

/**
 * Onde cada coisa fica numa página do post. A mesma conta de {@code arteDoPost} em {@code app/src/dominio/post.ts}, que desenha a
 * prévia: {@code paridade-post/casos.json} trava as duas. Sobre a imagem o texto vai num painel da cor de fundo, então o
 * contraste é o das cores escolhidas, qualquer que seja a foto.
 */
final class ArteDoPost {

    private static final int LARGURA = FormatoDaArte.LARGURA;
    private static final int MARGEM = 80;
    /** O Instagram cobre o topo e o pé do Stories com os botões dele. */
    private static final int MARGEM_DO_STORIES = 250;
    private static final int PAINEL_X = 60;
    private static final int RECUO = 40;
    private static final int TEXTO_X = PAINEL_X + RECUO;
    private static final int TEXTO_LARGURA = LARGURA - 2 * TEXTO_X;
    private static final int RAIO = 24;
    private static final int BARRA_LARGURA = 120;
    private static final int BARRA_ALTURA = 12;
    private static final int ESPACO = 36;
    private static final int MARCA_X = 240;
    private static final int MARCA_ALTURA = 128;
    private static final int MARCA_RECUO = 16;

    private ArteDoPost() {
    }

    /** {@code nomeDaMarca} sai quando a consultoria não tem logo. */
    static Arte montar(DocumentoDoPost doc, Pagina p, FormatoDaArte formato, String nomeDaMarca, boolean temLogo) {
        Cores c = doc.cores();
        boolean comImagem = p.fundo() == Fundo.IMAGEM && p.imagemId() != null;
        boolean destaque = p.fundo() == Fundo.DESTAQUE;
        String fundo = destaque ? c.destaque() : c.fundo();
        String corDoTexto = destaque ? textoSobre(c.destaque()) : c.texto();
        int margem = formato == FormatoDaArte.STORIES ? MARGEM_DO_STORIES : MARGEM;
        int fim = formato.altura() - margem;
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (comImagem) {
            elementos.add(new Arte.Foto(new Retangulo(0, 0, LARGURA, formato.altura()), 0, 0));
        }
        if (doc.comMarca()) {
            int y = fim - MARCA_ALTURA;
            if (comImagem) {
                elementos.add(new Arte.Forma(new Retangulo(MARCA_X, y, LARGURA - 2 * MARCA_X, MARCA_ALTURA), fundo, RAIO));
            }
            Retangulo lugar = new Retangulo(MARCA_X + RECUO, y + MARCA_RECUO, LARGURA - 2 * (MARCA_X + RECUO), MARCA_ALTURA - 2 * MARCA_RECUO);
            elementos.add(temLogo ? new Arte.Logo(lugar) : new Arte.Texto(lugar, nomeDaMarca, doc.fonte(), corDoTexto, 48, 24, 1));
            fim = y - ESPACO;
        }
        int recuo = comImagem ? RECUO : 0;
        int area = fim - margem;
        // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
        int cabe = (comImagem ? area * 7 / 10 : area) - 2 * recuo;
        String titulo = TextoDaArte.limpar(p.titulo());
        String texto = TextoDaArte.limpar(p.texto());
        if (titulo.isEmpty() && texto.isEmpty()) {
            return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
        }
        int barra = titulo.isEmpty() ? 0 : BARRA_ALTURA + ESPACO;
        int alturaDoTitulo = 0;
        if (!titulo.isEmpty()) {
            int espaco = texto.isEmpty() ? cabe - barra : (cabe - barra) / 2;
            alturaDoTitulo = altura(titulo(titulo, doc.fonte(), corDoTexto, 0, espaco));
        }
        int entre = titulo.isEmpty() || texto.isEmpty() ? 0 : ESPACO;
        int alturaDoTexto = texto.isEmpty() ? 0 : altura(texto(texto, corDoTexto, 0, cabe - barra - alturaDoTitulo - entre));
        int bloco = barra + alturaDoTitulo + entre + alturaDoTexto + 2 * recuo;
        int topo = margem + (p.posicao() == Posicao.TOPO ? 0 : p.posicao() == Posicao.BASE ? area - bloco : (area - bloco) / 2);
        if (comImagem) {
            elementos.add(new Arte.Forma(new Retangulo(PAINEL_X, topo, LARGURA - 2 * PAINEL_X, bloco), fundo, RAIO));
        }
        int y = topo + recuo;
        if (!titulo.isEmpty()) {
            elementos.add(new Arte.Forma(new Retangulo((LARGURA - BARRA_LARGURA) / 2, y, BARRA_LARGURA, BARRA_ALTURA),
                    destaque ? corDoTexto : c.destaque(), BARRA_ALTURA / 2));
            elementos.add(titulo(titulo, doc.fonte(), corDoTexto, y + barra, alturaDoTitulo));
        }
        if (!texto.isEmpty()) {
            elementos.add(texto(texto, corDoTexto, y + barra + alturaDoTitulo + entre, alturaDoTexto));
        }
        return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
    }

    private static Arte.Texto titulo(String texto, FonteDaArte fonte, String cor, int y, int altura) {
        return new Arte.Texto(new Retangulo(TEXTO_X, y, TEXTO_LARGURA, altura), texto, fonte, cor, 112, 52, 6);
    }

    private static Arte.Texto texto(String texto, String cor, int y, int altura) {
        return new Arte.Texto(new Retangulo(TEXTO_X, y, TEXTO_LARGURA, altura), texto, FonteDaArte.TEXTO, cor, 52, 36, 16);
    }

    /** Altura das linhas depois do ajuste, para cima: com ela, o mesmo ajuste dá o mesmo tamanho. */
    private static int altura(Arte.Texto t) {
        TextoDaArte.Resultado r = TextoDaArte.ajustar(t);
        return (r.linhas().size() * r.tamanho() * 115 + 99) / 100;
    }

    /** Branco ou preto, o que contrastar mais: sempre passa de 4,5:1. O mesmo {@code textoSobre} de {@code tema/tokens.ts}. */
    private static String textoSobre(String fundo) {
        double l = luminancia(fundo) + 0.05;
        return 1.05 / l >= l / 0.05 ? "#FFFFFF" : "#000000";
    }

    private static double luminancia(String cor) {
        return 0.2126 * canal(cor, 1) + 0.7152 * canal(cor, 3) + 0.0722 * canal(cor, 5);
    }

    private static double canal(String cor, int inicio) {
        double v = Integer.parseInt(cor.substring(inicio, inicio + 2), 16) / 255.0;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
}
