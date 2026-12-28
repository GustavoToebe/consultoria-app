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
        // Stories sem moldura: antes, cada foto era uma tira de 536×1920.
        Arte stories = LayoutDaComparacao.arte(FormatoDaArte.STORIES, 2, opcoes(null, true, 100, 0.75));
        assertThat(stories.fundo()).isEqualTo("#111111");
        // Só no Stories: a primeira foto desfocada atrás de tudo, sem entrar na conta dos quadros.
        assertThat(stories.elementos().getFirst()).isEqualTo(new Arte.Desfoque(new Retangulo(0, 0, 1080, 1920), 0));
        for (FormatoDaArte formato : List.of(FormatoDaArte.QUADRADO, FormatoDaArte.FEED)) {
            assertThat(LayoutDaComparacao.arte(formato, 2, opcoes(null, true, 100, 0.75)).elementos())
                    .noneMatch(Arte.Desfoque.class::isInstance);
        }
        assertThat(stories.lugaresDasFotos()).containsExactly(new Retangulo(0, 548, 536, 714), new Retangulo(544, 548, 536, 714));
        assertThat(stories.elementos()).filteredOn(Arte.Logo.class::isInstance).map(e -> ((Arte.Logo) e).lugar())
                .containsExactly(new Retangulo(240, 1584, 600, 86));
    }

    /** Todas as combinações: fotos iguais e dentro do quadro, etiqueta inteira na foto, título, logo e nome sem tocar nelas. */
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
            assertThat(Math.abs(f.largura() - f.altura() * proporcao)).as(caso).isLessThan(1 + proporcao);
            assertThat(f.x() >= (i == 0 ? 0 : fotos.get(i - 1).x() + f.largura() + 1) && f.x() + f.largura() <= 1080).as(caso).isTrue();
            assertThat(f.y() >= 0 && f.y() + f.altura() <= formato.altura()).as(caso).isTrue();
            if (formato == FormatoDaArte.STORIES) {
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
