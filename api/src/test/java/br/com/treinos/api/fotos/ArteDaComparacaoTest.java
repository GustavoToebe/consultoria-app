package br.com.treinos.api.fotos;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.FotoDaArte;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.InputStream;
import java.util.Locale;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/** O arranjo da imagem e a regra do título: os casos de {@code paridade-arte/arte-casos.json} são os mesmos do app. */
class ArteDaComparacaoTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static JsonNode casos;

    @BeforeAll
    static void ler() throws Exception {
        try (InputStream in = ArteDaComparacaoTest.class.getResourceAsStream("/paridade-arte/arte-casos.json")) {
            casos = JSON.readTree(in);
        }
    }

    @TestFactory
    Stream<DynamicTest> arranjoIgualAoDaPrevia() {
        assertThat(casos.path("artes").size()).isGreaterThanOrEqualTo(9);
        return casos.path("artes").valueStream().map(caso -> DynamicTest.dynamicTest(
                caso.path("formato").asString() + " " + caso.path("quantidade").asInt() + " " + caso.path("opcoes").path("moldura"), () -> {
                    JsonNode o = caso.path("opcoes");
                    Arte arte = LayoutDaComparacao.arte(FormatoDaArte.valueOf(caso.path("formato").asString()), caso.path("quantidade").asInt(),
                            new LayoutDaComparacao.Opcoes(
                                    o.path("moldura").isNull() ? null : LayoutDaComparacao.Moldura.valueOf(o.path("moldura").asString()),
                                    o.path("titulo").isNull() ? null : o.path("titulo").asString(),
                                    o.path("antes").isNull() ? null : o.path("antes").asInt(),
                                    o.path("comMarca").asBoolean(), o.path("logoLargura").asInt(), o.path("logoAltura").asInt(),
                                    o.path("nomeDaMarca").asString(), o.path("corDaMarca").asString(),
                                    FonteDaArte.valueOf(o.path("fonteDaMarca").asString()), o.path("proporcao").asDouble()));
                    ObjectNode obtida = JSON.valueToTree(arte);
                    for (int i = 0; i < arte.elementos().size(); i++) {
                        ((ObjectNode) obtida.path("elementos").get(i)).put("tipo", arte.elementos().get(i).getClass().getSimpleName().toLowerCase(Locale.ROOT));
                    }
                    assertThat((JsonNode) obtida).isEqualTo(caso.path("esperado"));
                }));
    }

    @TestFactory
    Stream<DynamicTest> proporcaoIgualADoApp() {
        assertThat(casos.path("proporcoes").size()).isGreaterThanOrEqualTo(11);
        return casos.path("proporcoes").valueStream().map(caso -> DynamicTest.dynamicTest(caso.path("nome").asString(), () ->
                assertThat(LayoutDaComparacao.proporcao(caso.path("fotos").valueStream()
                        .map(f -> new FotoDaArte.Alvo(f.path("largura").asInt(), f.path("altura").asInt())).toList(),
                        caso.path("inteira").asInt())).isEqualTo(caso.path("esperado").asDouble())));
    }

    @TestFactory
    Stream<DynamicTest> tituloIgualAoDoApp() {
        return casos.path("titulos").valueStream().map(caso -> DynamicTest.dynamicTest(caso.path("titulo").asString(), () ->
                assertThat(TituloDaComparacao.problema(caso.path("titulo").asString(), "Outro Nome Fictício", null, FonteDaArte.valueOf(caso.path("fonte").asString())))
                        .isEqualTo(caso.path("esperado").isNull() ? null : caso.path("esperado").asString())));
    }

    @Test
    void nomeDoAlunoNaoSai() {
        assertThat(problema("Ana em 90 dias", "Ana Dias")).isEqualTo(TituloDaComparacao.COM_NOME);
        assertThat(problema("A evolução da JOÃO", "João Exemplo")).isEqualTo(TituloDaComparacao.COM_NOME);
        // O sobrenome que é palavra comum de título não atrapalha; o parecido não conta.
        assertThat(problema("90 dias de evolução", "Ana Dias")).isNull();
        assertThat(problema("Anatomia do treino", "Ana Dias")).isNull();
    }

    @Test
    void nomeCurtoColadoOuApelidoTambemNaoSai() {
        for (String titulo : new String[] {"Foco da Li", "Li: 90 dias"}) {
            assertThat(problema(titulo, "Li Exemplo")).as(titulo).isEqualTo(TituloDaComparacao.COM_NOME);
        }
        for (String titulo : new String[] {"#AnaSilva", "Ana90dias", "AnaDaSilva", "SilvaAna", "#TimeAnaSilva", "ana_silva", "A força da Silva"}) {
            assertThat(problema(titulo, "Ana da Silva")).as(titulo).isEqualTo(TituloDaComparacao.COM_NOME);
        }
        assertThat(problema("#AnaDias", "Ana Dias")).isEqualTo(TituloDaComparacao.COM_NOME);
        assertThat(problema("Evolução do Tigrão", "Ana Dias", "Tigrão_90")).isEqualTo(TituloDaComparacao.COM_NOME);
        assertThat(problema("#TigraoForte", "Ana Dias", "Tigrão Forte")).isEqualTo(TituloDaComparacao.COM_NOME);
        // O que o próprio app sugere passa com inicial solta no nome, partícula e apelido que é palavra comum.
        assertThat(problema("Antes e depois", "E. Dias")).isNull();
        assertThat(problema("90 dias de evolução", "Ana Dias", "Dias")).isNull();
        assertThat(problema("Canadá da semana", "Ana da Silva")).isNull();
    }

    private static String problema(String titulo, String nome) {
        return problema(titulo, nome, null);
    }

    private static String problema(String titulo, String nome, String apelido) {
        return TituloDaComparacao.problema(titulo, nome, apelido, FonteDaArte.PADRAO);
    }
}
