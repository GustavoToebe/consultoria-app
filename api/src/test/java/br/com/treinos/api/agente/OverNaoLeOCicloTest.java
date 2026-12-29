package br.com.treinos.api.agente;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/** O Over não lê o ciclo menstrual (C9 de docs/planos/ciclo-refeito.md): nem classe, nem coluna, nem tabela. Só a chave, para a Ajuda. */
class OverNaoLeOCicloTest {

    private static final Pattern CICLO = Pattern.compile("(?i)ciclo_(registro|dia|momento|ativado|consentimento|duracao|compartilhamento|mostrar)"
            + "|api\\.ciclo\\.(?!CicloProperties)|getCiclo(Ativado|Consentimento|Duracao|Compartilhamento|Convite)|isCicloMostrar");

    @Test
    void nenhumaFonteDoAssistenteCitaOCiclo() throws IOException {
        try (var fontes = Files.walk(Path.of("src/main/java/br/com/treinos/api/agente"))) {
            var java = fontes.filter(p -> p.toString().endsWith(".java")).toList();
            assertThat(java).hasSizeGreaterThan(10);
            for (Path p : java) {
                assertThat(CICLO.matcher(Files.readString(p)).find()).as(p.toString()).isFalse();
            }
        }
    }
}
