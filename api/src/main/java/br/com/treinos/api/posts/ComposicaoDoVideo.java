package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.Retangulo;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static br.com.treinos.api.posts.ArteDaLogo.visivel;
import static br.com.treinos.api.posts.ArteDoPapelDeParede.escrevivel;
import static br.com.treinos.api.posts.ArteDoPost.brilhoDe;
import static br.com.treinos.api.posts.ArteDoPost.mistura;
import static br.com.treinos.api.posts.ArteDoPost.textoSobre;

/**
 * O que o ffmpeg do contêiner de vídeo monta: as imagens (fundo do estilo, um título por cena e a cena final, na mesma descrição
 * dos posts) e o filtro que as junta à gravação. Texto só entra como imagem: o filtro leva apenas números e os índices das
 * entradas ({@code 0} = a gravação; {@code 1} em diante = as imagens, na ordem devolvida).
 */
final class ComposicaoDoVideo {

    /** Entra no resumo do pedido: mudou o desenho ou o filtro, o que já foi gerado deixa de valer. */
    static final String VERSAO = "1";

    static final int LARGURA = 1080;
    static final int ALTURA = 1920;
    private static final int TITULO_ALTURA = 300;
    private static final int TITULO_TOPO = 60;
    private static final int QUADRO_LARGURA = 960;
    private static final int QUADRO_ALTURA = 1440;
    private static final int QUADRO_TOPO = 400;

    /** Sem isto o RGB vira YUV pela matriz BT.601, o player lê como BT.709 e a cor da marca sai deslocada. */
    private static final String COR = "out_color_matrix=bt709:out_range=tv";

    private ComposicaoDoVideo() {
    }

    /** {@code semFundo}: o título é um PNG transparente por cima do fundo. */
    record Imagem(Arte arte, boolean semFundo, boolean comLogo) {
    }

    /** Fundo, um título por cena e a cena final. {@code arroba} nulo = a consultoria não cadastrou o Instagram. */
    static List<Imagem> imagens(ArteDaLogo.Modelo m, RoteiroDeVideo roteiro, String nome, String cor, String arroba, boolean temLogo) {
        List<Imagem> saida = new ArrayList<>();
        saida.add(new Imagem(tela(m, enfeites(m, cor)), false, false));
        for (RoteiroDeVideo.Cena cena : roteiro.cenas()) {
            saida.add(new Imagem(titulo(m, cor, cena.titulo()), true, false));
        }
        saida.add(new Imagem(encerramento(m, nome, cor, arroba, temLogo), false, temLogo));
        return saida;
    }

    private static Arte tela(ArteDaLogo.Modelo m, List<Arte.Elemento> elementos) {
        return new Arte(LARGURA, ALTURA, fundo(m), List.copyOf(elementos));
    }

    private static String fundo(ArteDaLogo.Modelo m) {
        return m.nasceEscuro ? m.fundoEscuro : m.fundoClaro;
    }

    private static String texto(ArteDaLogo.Modelo m) {
        return m.nasceEscuro ? m.textoNoEscuro : m.textoNoClaro;
    }

    private static FonteDaArte fonte(ArteDaLogo.Modelo m) {
        return switch (m) {
            case MINIMALISTA -> FonteDaArte.PADRAO;
            case IMPACTO -> FonteDaArte.BLOCO;
            case ELEGANTE -> FonteDaArte.SERIFADA;
            case MODERNO, NEON -> FonteDaArte.TEXTO;
        };
    }

    private static List<Arte.Elemento> enfeites(ArteDaLogo.Modelo m, String cor) {
        String fundo = fundo(m);
        String marca = visivel(cor, fundo);
        List<Arte.Elemento> em = new ArrayList<>();
        switch (m) {
            case MINIMALISTA -> em.add(new Arte.Forma(new Retangulo(420, 372, 240, 12), marca, 6));
            case IMPACTO -> {
                em.add(new Arte.Forma(new Retangulo(0, 0, LARGURA, 370), marca, 0));
                em.add(new Arte.Forma(new Retangulo(0, ALTURA - 40, LARGURA, 40), marca, 0));
            }
            case ELEGANTE -> {
                String fio = mistura(marca, fundo, 60);
                em.add(new Arte.Forma(new Retangulo(60, 376, LARGURA - 120, 6), fio, 0));
                em.add(new Arte.Forma(new Retangulo(60, ALTURA - 50, LARGURA - 120, 6), fio, 0));
            }
            case MODERNO -> {
                // Pequeno: o título em duas linhas começa perto de x=60, y=100.
                em.add(new Arte.Forma(new Retangulo(-200, -200, 300, 300), marca, 150));
                em.add(new Arte.Forma(new Retangulo(LARGURA - 260, ALTURA - 260, 560, 560), brilhoDe(cor), 280));
            }
            case NEON -> em.add(new Arte.Halo(new Retangulo(-360, 160, 1800, 1800), brilhoDe(cor), 28));
        }
        return em;
    }

    private static Arte titulo(ArteDaLogo.Modelo m, String cor, String titulo) {
        FonteDaArte fonte = fonte(m);
        String escrito = escrevivel(m == ArteDaLogo.Modelo.IMPACTO ? titulo.toUpperCase(Locale.ROOT) : titulo, fonte);
        String naCor = m == ArteDaLogo.Modelo.IMPACTO ? textoSobre(visivel(cor, fundo(m))) : texto(m);
        Arte.Brilho brilho = m == ArteDaLogo.Modelo.NEON ? new Arte.Brilho(brilhoDe(cor), 18, 4, 16) : null;
        List<Arte.Elemento> em = escrito.isEmpty() ? List.of() : List.of(new Arte.Texto(new Retangulo(60, 0, 960, TITULO_ALTURA),
                escrito, fonte, naCor, 96, 40, 2, null, null, brilho));
        return new Arte(LARGURA, TITULO_ALTURA, fundo(m), em);
    }

    private static Arte encerramento(ArteDaLogo.Modelo m, String nome, String cor, String arroba, boolean temLogo) {
        List<Arte.Elemento> em = enfeites(m, cor);
        if (m == ArteDaLogo.Modelo.IMPACTO) {
            em.removeFirst(); // A faixa de cima é do título da cena; no fim ficaria vazia.
        }
        if (temLogo) {
            em.add(new Arte.Logo(new Retangulo(190, 480, 700, 440)));
        }
        int topo = temLogo ? 1000 : 760;
        FonteDaArte fonte = fonte(m);
        String escrito = escrevivel(m == ArteDaLogo.Modelo.IMPACTO ? nome.toUpperCase(Locale.ROOT) : nome, fonte);
        if (!escrito.isEmpty()) {
            em.add(new Arte.Texto(new Retangulo(60, topo, 960, 280), escrito, fonte, texto(m), 110, 40, 2));
        }
        if (arroba != null) {
            em.add(new Arte.Texto(new Retangulo(60, topo + 320, 960, 100), "@" + arroba, FonteDaArte.TEXTO, visivel(cor, fundo(m)),
                    60, 32, 1));
        }
        return tela(m, em);
    }

    /** A gravação no meio, o título da vez em cima e a cena final no fim. */
    static String filtro(RoteiroDeVideo roteiro) {
        int cenas = roteiro.cenas().size();
        String duracao = segundos(roteiro.duracao());
        StringBuilder f = new StringBuilder();
        f.append("[0:v]fps=30,trim=duration=").append(duracao).append(",scale=").append(QUADRO_LARGURA).append(':')
                .append(QUADRO_ALTURA).append(":force_original_aspect_ratio=decrease:force_divisible_by=2:").append(COR)
                .append(",format=yuv420p,setsar=1[g];\n");
        f.append("[1:v]scale=").append(COR).append(",format=yuv420p,loop=loop=-1:size=1,fps=30,trim=duration=").append(duracao)
                .append("[f];\n");
        for (int i = 0; i < cenas; i++) {
            f.append('[').append(i + 2).append(":v]scale=").append(COR).append(",format=yuva420p[t").append(i).append("];\n");
        }
        f.append("[f][g]overlay=x=(W-w)/2:y=").append(QUADRO_TOPO).append("+(").append(QUADRO_ALTURA)
                .append("-h)/2:eof_action=repeat[v0];\n");
        for (int i = 0; i < cenas; i++) {
            RoteiroDeVideo.Cena c = roteiro.cenas().get(i);
            f.append("[v").append(i).append("][t").append(i).append("]overlay=x=0:y=").append(TITULO_TOPO)
                    .append(":enable='gte(t,").append(segundos(c.inicio())).append(")*lt(t,").append(segundos(c.fim()))
                    .append(")'[v").append(i + 1).append("];\n");
        }
        f.append("[v").append(cenas).append("]format=yuv420p,setsar=1[cenas];\n");
        f.append('[').append(cenas + 2).append(":v]scale=").append(COR).append(",format=yuv420p,loop=loop=-1:size=1,fps=30,trim=duration=")
                .append(segundos(roteiro.encerramento())).append(",setsar=1[fim];\n");
        return f.append("[cenas][fim]concat=n=2:v=1:a=0[v]\n").toString();
    }

    /**
     * Papel animado: a gravação em tons de cinza pintada com a cor da marca (preto fica preto, branco vira a cor), sem passar de
     * 1920x1080 (deitado) ou 1080x2340 (em pé) nem de 60 s.
     */
    static String filtroDoPapel(String cor) {
        int rgb = Integer.parseInt(visivel(cor, "#000000").substring(1), 16);
        return String.format(Locale.ROOT, "[0:v]fps=30,trim=duration=60,"
                        + "scale=w='if(gt(iw,ih),min(iw,1920),min(iw,1080))':h='if(gt(iw,ih),min(ih,1080),min(ih,2340))'"
                        + ":force_original_aspect_ratio=decrease:force_divisible_by=2,"
                        + "format=gray,format=rgb24,colorchannelmixer=rr=%.4f:gg=%.4f:bb=%.4f,"
                        + "scale=%s,format=yuv420p,setsar=1[v]%n",
                (rgb >> 16) / 255.0, (rgb >> 8 & 0xFF) / 255.0, (rgb & 0xFF) / 255.0, COR);
    }

    private static String segundos(double s) {
        return String.format(Locale.ROOT, "%.3f", s);
    }
}
