package br.com.treinos.api.consultoria;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.web.ValidacaoException;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

/**
 * Regra pura das opções dos PDFs, sem banco. Lê a mesma fixture {@code paridade-opcoes-pdf/casos.json} que
 * {@code app/src/dominio/configuracaoPdf.paridade.test.ts}: opção, seção ou limite mudado num lado só quebra o outro.
 */
class OpcoesPdfTest {

    private final JsonMapper json = JsonMapper.builder().build();

    private JsonNode fixture() throws IOException {
        try (InputStream in = getClass().getResourceAsStream("/paridade-opcoes-pdf/casos.json")) {
            assertThat(in).as("fixture paridade-opcoes-pdf/casos.json").isNotNull();
            return json.readTree(in);
        }
    }

    @Test
    void modelosIguaisAosDaFixture() throws IOException {
        List<String> modelos = fixture().get("modelos").valueStream().map(JsonNode::asString).toList();
        assertThat(Arrays.stream(Consultoria.ModeloPdf.values()).map(Enum::name)).containsExactlyElementsOf(modelos);
    }

    @Test
    void esquemaIgualAoDaFixture() throws IOException {
        var formas = new LinkedHashMap<String, Object>();
        OpcoesPdf.ESQUEMA.forEach((grupo, regras) -> {
            var opcoes = new LinkedHashMap<String, Object>();
            regras.forEach((chave, regra) -> opcoes.put(chave, regra.forma()));
            formas.put(grupo, opcoes);
        });
        JsonNode daqui = json.valueToTree(formas);
        assertThat(daqui).isEqualTo(fixture().get("esquema"));
    }

    @TestFactory
    Stream<DynamicTest> casosDeParidade() throws IOException {
        JsonNode casos = fixture().get("casos");
        assertThat(casos.size()).isGreaterThan(30);
        return casos.valueStream().map(caso -> DynamicTest.dynamicTest(caso.get("nome").asString(), () -> {
            List<String> campos = caso.get("campos").valueStream().map(JsonNode::asString).toList();
            if (campos.isEmpty()) {
                assertThat(json.readTree(OpcoesPdf.validarParaGravar(caso.get("entrada")))).isEqualTo(caso.get("limpo"));
                return;
            }
            var recusa = catchThrowableOfType(ValidacaoException.class, () -> OpcoesPdf.validarParaGravar(caso.get("entrada")));
            assertThat(recusa).isNotNull();
            assertThat(recusa.getProblemas()).extracting(ApiError.FieldError::field).containsExactlyInAnyOrderElementsOf(campos);
        }));
    }

    @Test
    void paginaPublicaRecebeSoOEstilo() {
        JsonNode gravado = json.readTree("""
                {"cores": {"destaque": "VERDE"}, "rodape": {"texto": "Só para alunos"}, "dieta": {"textoLivre": "Interno"}}""");
        assertThat(OpcoesPdf.publicas(gravado)).isEqualTo(json.readTree("{\"cores\": {\"destaque\": \"VERDE\"}}"));
    }
}
