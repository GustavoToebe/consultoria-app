package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.TextoDaArte;
import br.com.treinos.api.posts.DesenhoDoPost.Bloco;
import br.com.treinos.api.posts.DocumentoDoPost.Cores;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.Posicao;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Interpreta o desenho ({@link DesenhoDoPost}) numa página do post. A mesma conta de {@code arteDoPost} em
 * {@code app/src/dominio/post.ts}, que desenha a prévia: {@code paridade-post/casos.json} trava as duas. Sobre a imagem o texto
 * vai num painel da cor de fundo, então o contraste é o das cores escolhidas, qualquer que seja a foto.
 */
final class ArteDoPost {

    private static final int LARGURA = FormatoDaArte.LARGURA;
    private static final Map<FormatoDaArte, DesenhoDoPost> DESENHO = DesenhoDoPost.carregar("padrao", "texto");

    private ArteDoPost() {
    }

    /** {@code nomeDaMarca} sai quando a consultoria não tem logo. */
    static Arte montar(DocumentoDoPost doc, Pagina p, FormatoDaArte formato, String nomeDaMarca, boolean temLogo) {
        DesenhoDoPost d = DESENHO.get(formato);
        Cores c = doc.cores();
        boolean comImagem = p.fundo() == Fundo.IMAGEM && p.imagemId() != null;
        Map<String, String> papeis = p.fundo() == Fundo.DESTAQUE ? d.noDestaque() : d.cores();
        Map<String, String> doPost = Map.of("fundo", c.fundo(), "texto", c.texto(), "destaque", c.destaque(),
                "sobreDestaque", textoSobre(c.destaque()));
        String fundo = doPost.get(papeis.get("fundo"));
        Map<String, String> campos = Map.of("titulo", TextoDaArte.limpar(p.titulo()), "texto", TextoDaArte.limpar(p.texto()));
        int margem = d.margem();
        int fim = formato.altura() - margem;
        List<Arte.Elemento> elementos = new ArrayList<>();
        if (comImagem) {
            elementos.add(new Arte.Foto(new Retangulo(0, 0, LARGURA, formato.altura()), 0, 0));
        }
        if (doc.comMarca()) {
            DesenhoDoPost.Marca m = d.marca();
            int y = fim - m.altura();
            if (comImagem) {
                elementos.add(new Arte.Forma(new Retangulo(m.x(), y, m.largura(), m.altura()), fundo, m.raio()));
            }
            Retangulo lugar = new Retangulo(m.x() + m.recuoX(), y + m.recuoY(), m.largura() - 2 * m.recuoX(), m.altura() - 2 * m.recuoY());
            elementos.add(temLogo ? new Arte.Logo(lugar) : new Arte.Texto(lugar, nomeDaMarca, fonte(m.nome().fonte(), doc),
                    doPost.get(papeis.get(m.nome().cor())), m.nome().maximo(), m.nome().minimo(), 1));
            fim = y - m.espaco();
        }
        List<Bloco> blocos = d.pilha().stream().filter(b -> {
            String campo = b.tipo().equals("texto") ? b.campo() : b.se();
            return campo == null || !campos.get(campo).isEmpty();
        }).toList();
        if (blocos.isEmpty()) {
            return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
        }
        int recuo = comImagem ? d.painel().recuo() : 0;
        int area = fim - margem;
        // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
        int cabe = (comImagem ? area * d.painel().alturaMaxima() / 100 : area) - 2 * recuo;
        int usado = blocos.stream().filter(b -> b.tipo().equals("forma")).mapToInt(Bloco::altura).sum();
        long textos = blocos.stream().filter(b -> b.tipo().equals("texto")).count();
        int[] alturas = new int[blocos.size()];
        for (int i = 0; i < alturas.length; i++) {
            Bloco b = blocos.get(i);
            alturas[i] = switch (b.tipo()) {
                case "forma" -> b.altura();
                // Cada texto toma no máximo a sua parte do que ainda sobra.
                case "texto" -> altura(texto(b, doc, campos, doPost, papeis, 0, (int) ((cabe - usado - i * d.espaco()) / textos--)));
                default -> throw new IllegalStateException("bloco desconhecido no desenho do post: " + b.tipo());
            };
            usado += b.tipo().equals("texto") ? alturas[i] : 0;
        }
        int bloco = java.util.Arrays.stream(alturas).sum() + (alturas.length - 1) * d.espaco() + 2 * recuo;
        int topo = margem + (p.posicao() == Posicao.TOPO ? 0 : p.posicao() == Posicao.BASE ? area - bloco : (area - bloco) / 2);
        if (comImagem) {
            elementos.add(new Arte.Forma(new Retangulo(d.painel().x(), topo, d.painel().largura(), bloco), fundo, d.painel().raio()));
        }
        int y = topo + recuo;
        for (int i = 0; i < alturas.length; i++) {
            Bloco b = blocos.get(i);
            elementos.add(b.tipo().equals("texto")
                    ? texto(b, doc, campos, doPost, papeis, y, alturas[i])
                    : new Arte.Forma(new Retangulo(b.x(), y, b.largura(), b.altura()), doPost.get(papeis.get(b.cor())), b.raio()));
            y += alturas[i] + d.espaco();
        }
        return new Arte(LARGURA, formato.altura(), fundo, List.copyOf(elementos));
    }

    private static Arte.Texto texto(Bloco b, DocumentoDoPost doc, Map<String, String> campos, Map<String, String> doPost,
                                    Map<String, String> papeis, int y, int altura) {
        return new Arte.Texto(new Retangulo(b.x(), y, b.largura(), altura), campos.get(b.campo()), fonte(b.fonte(), doc),
                doPost.get(papeis.get(b.cor())), b.maximo(), b.minimo(), b.linhas());
    }

    private static FonteDaArte fonte(String nome, DocumentoDoPost doc) {
        return nome.equals("POST") ? doc.fonte() : FonteDaArte.valueOf(nome);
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
