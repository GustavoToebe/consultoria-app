package br.com.treinos.api.importacao.assistida;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

/** Os mesmos casos do jest ({@code chaveDoTermo.test.ts}): o que o app ensina tem de valer para a API. */
class ChaveDoTermoTest {

    @Test
    void comparaComoOApp() throws Exception {
        JsonNode casos = JsonMapper.builder().build()
                .readTree(Files.readString(Path.of("..", "app", "src", "dominio", "chaveDoTermo.casos.json")));
        assertThat(casos.size()).isGreaterThan(5);
        casos.forEach(c -> assertThat(ChaveDoTermo.de(c.path("tipo").asString(), c.path("termo").asString()))
                .as(c.path("termo").asString()).isEqualTo(c.path("chave").asString()));
    }

    @Test
    void tipoDaDuvidaViraTipoDoDicionario() {
        assertThat(ChaveDoTermo.tipo("EXERCICIO_NAO_RECONHECIDO")).isEqualTo("EXERCICIO");
        assertThat(ChaveDoTermo.tipo("ALIMENTO_NAO_RECONHECIDO")).isEqualTo("ALIMENTO");
        assertThat(ChaveDoTermo.tipo("SITUACAO_DO_ALUNO")).isNull();
    }
}
