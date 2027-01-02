package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/** O roteiro da base, as imagens e o filtro do ffmpeg (parte 6c). Puro. */
class VideoDaMarcaTest {

    private static Optional<RoteiroDeVideo> ler(String json) {
        return RoteiroDeVideo.ler(JsonMapper.builder().build().readTree(json.replace('\'', '"')));
    }

    private static final String CENA = "{'inicio':0,'fim':4.5,'titulo':'Seu  treino'}";

    @Test
    void leORoteiroComOEncerramentoPadrao() {
        RoteiroDeVideo r = ler("{'cenas':[" + CENA + ",{'inicio':6,'fim':9,'titulo':'Marque'}]}").orElseThrow();
        assertThat(r.cenas()).containsExactly(new RoteiroDeVideo.Cena(0, 4.5, "Seu treino"), new RoteiroDeVideo.Cena(6, 9, "Marque"));
        assertThat(r.encerramento()).isEqualTo(3);
        assertThat(r.duracao()).isEqualTo(9);
    }

    @Test
    void recusaOQueFogeDoFormato() {
        List<String> ruins = List.of("{}", "{'cenas':[]}", "{'cenas':[" + CENA + "],'encerramento':0}",
                "{'cenas':[" + CENA + "],'encerramento':'3'}",
                "{'cenas':[{'inicio':'0','fim':1,'titulo':'a'}]}", "{'cenas':[{'inicio':-1,'fim':1,'titulo':'a'}]}",
                "{'cenas':[{'inicio':2,'fim':2,'titulo':'a'}]}", "{'cenas':[{'inicio':0,'fim':1,'titulo':' '}]}",
                "{'cenas':[{'inicio':0,'fim':1,'titulo':'" + "a".repeat(61) + "'}]}",
                "{'cenas':[{'inicio':0,'fim':1,'titulo':'💪'}]}", "{'cenas':[{'inicio':0,'fim':58,'titulo':'a'}]}",
                // Sobrepostas.
                "{'cenas':[" + CENA + ",{'inicio':4,'fim':9,'titulo':'b'}]}");
        assertThat(ruins).allSatisfy(j -> assertThat(ler(j)).as(j).isEmpty());
    }

    @Test
    void oFiltroLevaSoNumerosMesmoEmPortugues() {
        Locale antes = Locale.getDefault();
        try {
            Locale.setDefault(Locale.forLanguageTag("pt-BR"));
            String f = ComposicaoDoVideo.filtro(ler("{'cenas':[" + CENA + "],'encerramento':2}").orElseThrow());
            assertThat(f).contains("enable='gte(t,0.000)*lt(t,4.500)'", "trim=duration=2.000", "[cenas][fim]concat")
                    .doesNotContain("treino");
            // Fundo (1), um título (2) e a cena final (3).
            assertThat(f).contains("[1:v]", "[2:v]", "[3:v]").doesNotContain("[4:v]");
            assertThat(ComposicaoDoVideo.filtroDoPapel("#FF8000")).contains("rr=1.0000:gg=0.5020:bb=0.0000");
        } finally {
            Locale.setDefault(antes);
        }
    }

    @Test
    void desenhaOsCincoEstilosComNomeQueAFonteNaoEscreveESemArroba() {
        RoteiroDeVideo roteiro = ler("{'cenas':[" + CENA + "]}").orElseThrow();
        for (var modelo : ArteDaLogo.Modelo.values()) {
            var imagens = ComposicaoDoVideo.imagens(modelo, roteiro, "💪", "#22C55E", null, false);
            assertThat(imagens).hasSize(3);
            assertThat(imagens.get(1).semFundo()).isTrue();
            assertThat(imagens.getLast().arte().elementos()).noneMatch(Arte.Logo.class::isInstance)
                    .noneMatch(Arte.Texto.class::isInstance);
            for (var i : imagens) {
                assertThat(RenderizadorDeArte.png(i.arte(), i.semFundo(), null)).isNotEmpty();
            }
        }
    }
}
