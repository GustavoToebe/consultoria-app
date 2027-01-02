package br.com.treinos.api.fotos;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.Retangulo;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Geometria da imagem de comparação, sem desenhar e sem arquivo. */
class LayoutDaComparacaoTest {

    private static LayoutDaComparacao.Opcoes opcoes(LayoutDaComparacao.Moldura moldura, boolean comMarca, int logo, double proporcao) {
        return new LayoutDaComparacao.Opcoes(moldura, moldura == null ? null : "Antes e depois", 0, comMarca, logo, logo,
                "Equipe Fictícia", "#E11D48", FonteDaArte.ESPORTIVA, proporcao);
    }

    @Test
    void duasFotosTresPorQuatro() {
        for (FormatoDaArte formato : FormatoDaArte.values()) {
            assertThat(LayoutDaComparacao.arte(formato, 2, opcoes(LayoutDaComparacao.Moldura.ESCURA, true, 0, 0.75)).lugaresDasFotos())
                    .as(formato.name()).allMatch(f -> f.largura() == 494 && f.altura() == 658);
        }
    }

    /** Sem moldura: as fotos coladas de ponta a ponta, com a logo na faixa de baixo, a mesma de quando há moldura. */
    @Test
    void semMolduraALogoFicaNaFaixaDeBaixo() {
        confereColadas(FormatoDaArte.QUADRADO, 2, new Retangulo(540, 0, 540, 964), new Retangulo(240, 984, 600, 76));
        confereColadas(FormatoDaArte.FEED, 2, new Retangulo(540, 0, 540, 1214), new Retangulo(240, 1236, 600, 92));
        confereColadas(FormatoDaArte.STORIES, 2, new Retangulo(540, 250, 540, 1310), new Retangulo(240, 1584, 600, 86));
        confereColadas(FormatoDaArte.QUADRADO, 3, new Retangulo(720, 32, 360, 900), new Retangulo(240, 984, 600, 76));
        confereColadas(FormatoDaArte.STORIES, 4, new Retangulo(810, 567, 270, 675), new Retangulo(240, 1584, 600, 86));
    }

    /** Sem logo não há faixa: duas fotos enchem o Quadrado e o Feed; no Stories, sem virar tira. */
    @Test
    void semMolduraESemLogoAsFotosEnchemOQuadro() {
        confereColadas(FormatoDaArte.QUADRADO, 2, new Retangulo(540, 0, 540, 1080), null);
        confereColadas(FormatoDaArte.FEED, 2, new Retangulo(540, 0, 540, 1350), null);
        confereColadas(FormatoDaArte.STORIES, 2, new Retangulo(540, 285, 540, 1350), null);
        confereColadas(FormatoDaArte.FEED, 3, new Retangulo(720, 225, 360, 900), null);
    }

    private static void confereColadas(FormatoDaArte formato, int quantidade, Retangulo ultima, Retangulo logo) {
        Arte arte = LayoutDaComparacao.arte(formato, quantidade, opcoes(null, logo != null, 100, 0.75));
        assertThat(arte.lugaresDasFotos().getFirst()).isEqualTo(new Retangulo(0, ultima.y(), ultima.largura(), ultima.altura()));
        assertThat(arte.lugaresDasFotos().getLast()).isEqualTo(ultima);
        assertThat(arte.elementos()).filteredOn(Arte.Logo.class::isInstance).map(e -> ((Arte.Logo) e).lugar())
                .containsExactlyElementsOf(logo == null ? List.of() : List.of(logo));
    }

    /** Todas as combinações: fotos iguais e dentro do quadro, etiqueta inteira na foto; título, logo e nome sem tocar nelas; nunca uma faixa lisa. */
    @Test
    void nadaCobreAFoto() {
        List<LayoutDaComparacao.Moldura> molduras = new ArrayList<>(Arrays.asList(LayoutDaComparacao.Moldura.values()));
        molduras.add(null);
        for (FormatoDaArte formato : FormatoDaArte.values()) {
            for (int quantidade = 1; quantidade <= 4; quantidade++) {
                for (LayoutDaComparacao.Moldura moldura : molduras) {
                    for (double proporcao : new double[] {0.45, 0.5, 2.0 / 3, 0.75, 0.8, 1.8}) {
                        confere(formato, quantidade, moldura, true, 100, proporcao);
                        confere(formato, quantidade, moldura, true, 0, proporcao);
                        confere(formato, quantidade, moldura, false, 100, proporcao);
                    }
                }
            }
        }
    }

    private static void confere(FormatoDaArte formato, int quantidade, LayoutDaComparacao.Moldura moldura, boolean comMarca, int logo,
                                double proporcao) {
        String caso = formato + " " + quantidade + " " + moldura + " " + comMarca + " " + logo + " " + proporcao;
        Arte arte = LayoutDaComparacao.arte(formato, quantidade, opcoes(moldura, comMarca, logo, proporcao));
        List<Retangulo> fotos = arte.lugaresDasFotos();
        assertThat(fotos).as(caso).hasSize(quantidade);
        for (int i = 0; i < quantidade; i++) {
            Retangulo f = fotos.get(i);
            assertThat(f.largura()).as(caso).isEqualTo(fotos.getFirst().largura()).isPositive();
            assertThat(f.altura()).as(caso).isEqualTo(fotos.getFirst().altura()).isPositive();
            if (moldura != null) {
                assertThat(Math.abs(f.largura() - f.altura() * proporcao)).as(caso).isLessThan(1 + proporcao);
            }
            assertThat(f.x() >= (i == 0 ? 0 : fotos.get(i - 1).x() + f.largura() + (moldura == null ? 0 : 1)) && f.x() + f.largura() <= 1080).as(caso).isTrue();
            assertThat(f.y() >= 0 && f.y() + f.altura() <= formato.altura()).as(caso).isTrue();
            if (formato == FormatoDaArte.STORIES && (moldura != null || quantidade > 1)) {
                assertThat(f.y() >= 250 && f.y() + f.altura() <= 1670).as(caso).isTrue();
            }
        }
        int etiquetas = 0;
        for (Arte.Elemento elemento : arte.elementos()) {
            if (elemento instanceof Arte.Texto t && t.fonte() == FonteDaArte.TEXTO) {
                Retangulo foto = fotos.get(etiquetas++);
                Retangulo e = t.lugar();
                assertThat(e.x() >= foto.x() && e.y() >= foto.y() && e.x() + e.largura() <= foto.x() + foto.largura()
                        && e.y() + e.altura() <= foto.y() + foto.altura()).as(caso).isTrue();
            } else if (elemento instanceof Arte.Texto t) {
                assertThat(fotos).as(caso).noneMatch(f -> cruza(f, t.lugar()));
            } else if (elemento instanceof Arte.Logo l) {
                assertThat(fotos).as(caso).noneMatch(f -> cruza(f, l.lugar()));
            }
        }
        assertThat(etiquetas).as(caso).isEqualTo(quantidade == 2 ? 2 : 0);
        // O que sobra em volta das fotos leva a primeira delas desfocada, atrás de tudo: sem moldura e na Escura do Stories.
        boolean sobra = moldura == null ? fotos.getFirst().altura() < formato.altura()
                : moldura == LayoutDaComparacao.Moldura.ESCURA && formato == FormatoDaArte.STORIES;
        assertThat(arte.elementos().getFirst() instanceof Arte.Desfoque).as(caso).isEqualTo(sobra);
    }

    private static boolean cruza(Retangulo a, Retangulo b) {
        return a.x() < b.x() + b.largura() && b.x() < a.x() + a.largura() && a.y() < b.y() + b.altura() && b.y() < a.y() + a.altura();
    }

    @Test
    void foraDeUmaAQuatroRecusa() {
        for (int quantidade : new int[] {0, 5}) {
            assertThatThrownBy(() -> LayoutDaComparacao.arte(FormatoDaArte.FEED, quantidade, opcoes(null, false, 0, 0.75)))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }
}
