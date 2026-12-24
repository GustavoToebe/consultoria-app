package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.InputStream;
import java.nio.file.Path;
import java.util.Locale;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O arquivo sai com a mesma arte da prévia: os casos vêm de {@code app/src/dominio/post.test.ts} (gerados com
 * {@code GERAR_PARIDADE=1}), que confere os mesmos do outro lado.
 */
class ArteDoPostTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void mesmaArteDaPreviaDoApp() throws Exception {
        JsonNode casos;
        try (InputStream in = getClass().getResourceAsStream("/paridade-post/casos.json")) {
            casos = JSON.readTree(in);
        }
        assertThat(casos.size()).isGreaterThan(10);
        for (JsonNode caso : casos) {
            DocumentoDoPost doc = JSON.treeToValue(caso.get("documento"), DocumentoDoPost.class);
            Arte arte = ArteDoPost.montar(doc, doc.paginas().getFirst(), doc.formato(), caso.get("nomeDaMarca").asString(),
                    caso.get("temLogo").asBoolean());
            assertThat(comTipo(arte)).as(doc.toString()).isEqualTo(caso.get("arte"));
        }
    }

    /** O app não alcança arquivo da API: leva uma cópia, feita por {@code scripts/arte/gerar-desenho-do-post.mjs}. */
    @Test
    void oDesenhoDoAppEACopiaDoDaApi() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/arte/desenho-do-post.json")) {
            assertThat(JSON.readTree(Path.of("..", "app", "src", "dominio", "desenhoDoPost.json").toFile()))
                    .as("rode node scripts/arte/gerar-desenho-do-post.mjs").isEqualTo(JSON.readTree(in));
        }
    }

    /** O app marca cada elemento com {@code tipo}; aqui o tipo é a classe. */
    private static JsonNode comTipo(Arte arte) {
        ObjectNode no = JSON.valueToTree(arte);
        no.remove("lugaresDasFotos");
        for (int i = 0; i < arte.elementos().size(); i++) {
            ((ObjectNode) no.get("elementos").get(i))
                    .put("tipo", arte.elementos().get(i).getClass().getSimpleName().toLowerCase(Locale.ROOT));
        }
        return JSON.readTree(no.toString());
    }
}
