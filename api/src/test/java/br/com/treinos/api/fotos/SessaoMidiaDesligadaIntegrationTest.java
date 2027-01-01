package br.com.treinos.api.fotos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.fotos.SessaoMidiaDeTeste.Cenario;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.util.Map;
import java.util.UUID;

import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.caminho;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.enviarFoto;
import static br.com.treinos.api.fotos.SessaoMidiaDeTeste.ler;
import static org.assertj.core.api.Assertions.assertThat;

/** Modo padrão de produção: fotos desligadas. A mídia do treino responde como as fotos (503 FOTOS_INDISPONIVEIS) e nada fala com o bucket. */
@AutoConfigureMockMvc
class SessaoMidiaDesligadaIntegrationTest extends AbstractIntegrationTest {

    @DynamicPropertySource
    static void desligarAsFotos(DynamicPropertyRegistry registry) {
        registry.add("treinos.fotos.habilitado", () -> "false");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private Cenario a;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        a = SessaoMidiaDeTeste.novo(api, banco);
    }

    @Test
    void enviarFotoEVideoDa503ComOMesmoCodigoDasFotosESemLinha() throws Exception {
        UUID m = UUID.randomUUID();
        JsonNode foto = api.ler(enviarFoto(mvc, a.login(), a.sessaoId(), m, FotosDeTeste.jpeg(Color.RED), 503));
        assertThat(foto.path("codigo").asString()).isEqualTo("FOTOS_INDISPONIVEIS");
        JsonNode video = api.post(caminho(a.sessaoId(), m) + "/video/iniciar", a.login(),
                Map.of("tamanho", 1000, "contentType", "video/mp4", "duracaoSegundos", 5), 503);
        assertThat(video.path("codigo").asString()).isEqualTo("FOTOS_INDISPONIVEIS");
        api.post(caminho(a.sessaoId(), m) + "/video/confirmar", a.login(), null, 503);
        assertThat(banco.queryForObject("select count(*) from sessao_midia where aluno_id = ?", Integer.class, a.alunoId())).isZero();
    }

    @Test
    void videoDoExercicioDa503EOUsoDizQueNaoHaArmazenamento() throws Exception {
        String exercicio = api.post("/exercicios", a.treinador(), Map.of("nome", "Exercício fictício sem bucket", "modalidade", "LIVRE"),
                200).get("id").asString();
        JsonNode erro = api.post("/exercicios/" + exercicio + "/video/iniciar", a.treinador(),
                Map.of("tamanho", 1000, "contentType", "video/mp4", "duracaoSegundos", 5), 503);
        assertThat(erro.path("codigo").asString()).isEqualTo("FOTOS_INDISPONIVEIS");
        assertThat(api.get("/exercicios/videos/uso", a.treinador(), 200).path("habilitado").asBoolean()).isFalse();
    }

    @Test
    void listarEApagarSeguemFuncionandoSemOBucket() throws Exception {
        assertThat(api.get("/aluno/sessoes-concluidas/" + a.sessaoId() + "/midias", a.login(), 200).path("midias")).isEmpty();
        ler(mvc, caminho(a.sessaoId(), UUID.randomUUID()) + "/arquivo", a.login(), 404);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .delete(caminho(a.sessaoId(), UUID.randomUUID())).header("X-Treinos-Cliente", "nativo")
                        .header("Authorization", ApiDeTeste.bearer(a.login())))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isNoContent());
    }
}
