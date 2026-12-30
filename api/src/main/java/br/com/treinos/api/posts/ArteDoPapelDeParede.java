package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.arte.TextoDaArte;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static br.com.treinos.api.posts.ArteDaLogo.visivel;
import static br.com.treinos.api.posts.ArteDoPost.brilhoDe;
import static br.com.treinos.api.posts.ArteDoPost.mistura;

/**
 * O papel de parede parado nos cinco estilos, com a cor, o nome e a logo da consultoria, na mesma descrição ({@link Arte}) dos
 * posts: sem IA e sem crédito. Os fundos são os dos cartões da logo ({@link ArteDaLogo.Modelo}). Os dois formatos têm o mesmo
 * lado menor, então as medidas valem para os dois. O que a fonte não escreve no nome sai do desenho, sem recusar.
 */
final class ArteDoPapelDeParede {

    enum Tela {
        COMPUTADOR(2560, 1440),
        CELULAR(1440, 3120);

        private final int largura;
        private final int altura;

        Tela(int largura, int altura) {
            this.largura = largura;
            this.altura = altura;
        }
    }

    private ArteDoPapelDeParede() {
    }

    static Arte montar(ArteDaLogo.Modelo m, Tela tela, String nome, String cor, boolean temLogo) {
        int w = tela.largura;
        int h = tela.altura;
        int cx = w / 2;
        int cy = h / 2;
        String fundo = m.nasceEscuro ? m.fundoEscuro : m.fundoClaro;
        String texto = m.nasceEscuro ? m.textoNoEscuro : m.textoNoClaro;
        String marca = visivel(cor, fundo);
        Retangulo todo = new Retangulo(0, 0, w, h);
        List<Arte.Elemento> em = new ArrayList<>();
        switch (m) {
            case MINIMALISTA -> {
                em.add(new Arte.Forma(new Retangulo(cx - 120, cy - 7, 240, 14), marca, 7));
                logo(em, temLogo, new Retangulo(cx - 260, cy - 330, 520, 260));
            }
            case IMPACTO -> {
                // Mais largo que a arte: o nome sangra pelos lados.
                String escrito = escrevivel(nome.toUpperCase(Locale.ROOT), FonteDaArte.BLOCO);
                if (!escrito.isEmpty()) {
                    em.add(new Arte.Texto(new Retangulo(-w * 6 / 100, 0, w * 112 / 100, temLogo ? h * 80 / 100 : h), escrito,
                            FonteDaArte.BLOCO, marca, 1400, 12, 3, null, 100, null));
                }
                logo(em, temLogo, new Retangulo(cx - 260, h * 80 / 100, 520, h * 12 / 100));
            }
            case ELEGANTE -> {
                String fio = mistura(marca, fundo, 60);
                em.add(new Arte.Forma(new Retangulo(0, cy - 5, w, 10), fio, 0));
                // Cada anel é um disco na cor com outro do fundo por cima.
                for (int raio : new int[] {300, 232}) {
                    disco(em, cx, cy, raio, fio);
                    disco(em, cx, cy, raio - 10, fundo);
                }
                Retangulo meio = new Retangulo(cx - 150, cy - 150, 300, 300);
                String escrito = escrevivel(nome, FonteDaArte.SERIFADA);
                if (temLogo) {
                    logo(em, true, meio);
                } else {
                    escrito.codePoints().filter(Character::isLetterOrDigit).findFirst().ifPresent(inicial ->
                            em.add(new Arte.Texto(meio, Character.toString(inicial).toUpperCase(Locale.ROOT), FonteDaArte.SERIFADA, texto,
                                    200, 40, 1)));
                }
            }
            case MODERNO -> {
                // Duas formas presas aos cantos, desenhadas na medida do computador; no celular ficam mais estreitas e altas.
                boolean alta = h > w;
                double sx = alta ? 0.62 : 1;
                double sy = alta ? 1.3 : 1;
                int raio = alta ? 200 : 300;
                em.add(mancha(todo, marca, raio, 0, 0, sx, sy, -400, -400, 1302, -400, 891, 827, -400, 686));
                em.add(mancha(todo, brilhoDe(cor), raio, w, h, sx, sy, -900, 400, -680, -560, 400, -400, 400, 400));
                logo(em, temLogo, alta ? new Retangulo(w - 470, 360, 400, 300) : new Retangulo(w - 820, 130, 640, 300));
            }
            case NEON -> {
                String brilho = brilhoDe(cor);
                em.add(new Arte.Halo(new Retangulo(cx - 1000, cy - 1000, 2000, 2000), brilho, 28));
                em.add(new Arte.Traco(todo, List.of(new Arte.Ponto(w * 9 / 100, cy), new Arte.Ponto(cx - 470, cy),
                        new Arte.Ponto(cx - 350, cy - 260), new Arte.Ponto(cx - 180, cy + 300), new Arte.Ponto(cx - 30, cy - 120),
                        new Arte.Ponto(cx + 70, cy), new Arte.Ponto(w * 92 / 100, cy)),
                        mistura(brilho, "#FFFFFF", 45), 14, false, new Arte.Brilho(brilho, 30, 5, 14)));
                logo(em, temLogo, new Retangulo(cx - 260, cy - 560, 520, 240));
            }
        }
        return new Arte(w, h, fundo, List.copyOf(em));
    }

    private static String escrevivel(String nome, FonteDaArte fonte) {
        StringBuilder saida = new StringBuilder();
        TextoDaArte.limpar(nome).chars().filter(c -> c == ' ' || fonte.escreve(String.valueOf((char) c)))
                .forEach(c -> saida.append((char) c));
        return TextoDaArte.limpar(saida.toString());
    }

    private static void logo(List<Arte.Elemento> em, boolean temLogo, Retangulo lugar) {
        if (temLogo) {
            em.add(new Arte.Logo(lugar));
        }
    }

    private static void disco(List<Arte.Elemento> em, int cx, int cy, int raio, String cor) {
        em.add(new Arte.Forma(new Retangulo(cx - raio, cy - raio, 2 * raio, 2 * raio), cor, raio));
    }

    /**
     * Uma forma cheia de cantos redondos: os pontos (x, y) são contados do canto ({@code cantoX}, {@code cantoY}) da arte, e a
     * borda passa {@code raio} px deles.
     */
    private static Arte.Traco mancha(Retangulo todo, String cor, int raio, int cantoX, int cantoY, double sx, double sy, int... xy) {
        List<Arte.Ponto> pontos = new ArrayList<>();
        for (int i = 0; i < xy.length; i += 2) {
            pontos.add(new Arte.Ponto(cantoX + (int) Math.round(xy[i] * sx), cantoY + (int) Math.round(xy[i + 1] * sy)));
        }
        return new Arte.Traco(todo, List.copyOf(pontos), cor, 2 * raio, true, null);
    }
}
