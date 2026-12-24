package br.com.treinos.api.leitura;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** A leitura única (quem vê cada uma) e o Dicionário por tipo. IA desligada; só nomes fictícios. */
@AutoConfigureMockMvc
class LeituraIntegrationTest extends AbstractIntegrationTest {

    private static final String APELIDOS = "/importacoes/assistidas/apelidos";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Leitura " + UUID.randomUUID(), "permissoes", permissoes), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício", "email",
                ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode ler(JsonNode login, String alvo, String texto, int esperado) throws Exception {
        return api.ler(mvc.perform(multipart("/leituras").param("alvo", alvo).param("texto", texto).param("modelo", "true")
                        .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn());
    }

    @Test
    void leituraRespondeNaHoraESoQuemPediuAEncontra() throws Exception {
        String texto = "Treino A\nSupino fictício 3x10";
        String id = ler(treinador, "TREINO", texto, 202).path("id").asString();

        JsonNode leitura = api.get("/leituras/" + id, treinador, 200);
        for (int i = 0; i < 300 && !"PRONTA".equals(leitura.path("estado").asString()); i++) {
            Thread.sleep(100);
            leitura = api.get("/leituras/" + id, treinador, 200);
        }

        // Sem IA e sem formato conhecido, volta só o texto para o leitor do app: nada de série inventada no servidor.
        assertThat(leitura.path("estado").asString()).isEqualTo("PRONTA");
        assertThat(leitura.path("resultado").path("texto").asString()).isEqualTo(texto);
        assertThat(leitura.path("resultado").path("lidoComIa").asBoolean()).isFalse();
        assertThat(leitura.path("resultado").path("treino").isNull()).isTrue();

        api.get("/leituras/" + id, membro(Set.of("TREINO_LER", "TREINO_ALTERAR")), 404);
        JsonNode outro = api.novoTreinador();
        api.get("/leituras/" + id, outro, 404);
        api.delete("/leituras/" + id, outro, 404);
        api.get("/leituras/" + id, membro(Set.of("ALUNO_LER")), 403);
        ler(membro(Set.of("TREINO_LER", "TREINO_ALTERAR")), "DIETA", texto, 403);
        api.delete("/leituras/" + id, treinador, 204);
        api.get("/leituras/" + id, treinador, 404);
    }

    @Test
    void noEditorDeUmAlunoOAlunoPrecisaSerAlcancadoEOPortaoDeSaudeBarraAIa() throws Exception {
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício Sem Aceite");
        String texto = "Treino A\nSupino fictício 3x10";

        // nem de um aluno nem de um modelo: recusado
        mvc.perform(multipart("/leituras").param("alvo", "TREINO").param("texto", texto)
                        .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isBadRequest());
        lerDoAluno(api.novoTreinador(), aluno, texto, 404);
        String id = lerDoAluno(treinador, aluno, texto, 202).path("id").asString();

        JsonNode leitura = api.get("/leituras/" + id, treinador, 200);
        for (int i = 0; i < 300 && !List.of("PRONTA", "FALHOU").contains(leitura.path("estado").asString()); i++) {
            Thread.sleep(100);
            leitura = api.get("/leituras/" + id, treinador, 200);
        }
        assertThat(leitura.path("resultado").path("aviso").asString()).isEqualTo("IA_BLOQUEADA");
        assertThat(leitura.path("resultado").path("avisos").get(0).asString()).contains("aviso de privacidade");
        assertThat(leitura.path("resultado").path("texto").asString()).isEqualTo(texto);
    }

    private JsonNode lerDoAluno(JsonNode login, UUID aluno, String texto, int esperado) throws Exception {
        return api.ler(mvc.perform(multipart("/leituras").param("alvo", "TREINO").param("texto", texto).param("alunoId", aluno.toString())
                        .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn());
    }

    @Test
    void caractereNuloNoTextoNaoDerrubaAGravacao() throws Exception {
        String id = ler(treinador, "TREINO", "Treino A\u0000\nRemada fictícia \\u0000 3x10", 202).path("id").asString();

        JsonNode leitura = api.get("/leituras/" + id, treinador, 200);
        for (int i = 0; i < 300 && !List.of("PRONTA", "FALHOU").contains(leitura.path("estado").asString()); i++) {
            Thread.sleep(100);
            leitura = api.get("/leituras/" + id, treinador, 200);
        }

        assertThat(leitura.path("estado").asString()).isEqualTo("PRONTA");
        // Só o caractere nulo sai; a sequência digitada fica.
        assertThat(leitura.path("resultado").path("texto").asString()).isEqualTo("Treino A\nRemada fictícia \\u0000 3x10");
    }

    private List<JsonNode> doDicionario(JsonNode login) throws Exception {
        return api.get(APELIDOS, login, 200).valueStream().toList();
    }

    private void ensinar(String tipo, String termo, String valor, UUID referencia, int esperado) throws Exception {
        var corpo = new java.util.HashMap<String, Object>(Map.of("tipo", tipo, "termoOriginal", termo, "valorMapeado", valor));
        corpo.put("referenciaId", referencia);
        api.post(APELIDOS, treinador, corpo, esperado);
    }

    @Test
    void oMesmoTermoValePorTipoESemAcentoNemPontuacao() throws Exception {
        ensinar("EXERCICIO", "Supino máq.", "Supino na máquina", null, 200);
        ensinar("ALIMENTO", "Supino máq.", "Alimento fictício", null, 200);
        ensinar("EXERCICIO", "supino maq", "Supino articulado", null, 200);

        assertThat(doDicionario(treinador)).extracting(a -> a.path("tipo").asString() + ":" + a.path("valorMapeado").asString())
                .containsExactlyInAnyOrder("EXERCICIO:Supino articulado", "ALIMENTO:Alimento fictício");

        ensinar("MOBILIDADE", "gato camelo", "Gato-camelo", null, 200);
        ensinar("MOBILIDADE", "90 90", "90/90 de quadril", null, 200);
        String id = doDicionario(treinador).stream().filter(a -> a.path("termoOriginal").asString().equals("90 90"))
                .findFirst().orElseThrow().path("id").asString();
        assertThat(api.put(APELIDOS + "/" + id, treinador, Map.of("tipo", "MOBILIDADE", "termoOriginal", "Gato, camelo",
                "valorMapeado", "Outro"), 409).path("codigo").asString()).isEqualTo("APELIDO_REPETIDO");
        api.put(APELIDOS + "/" + id, api.novoTreinador(), Map.of("tipo", "MOBILIDADE", "termoOriginal", "x",
                "valorMapeado", "Outro"), 404);
    }

    @Test
    void renomearOExercicioNaoPerdeACorrecaoEOIdDeOutraConsultoriaNaoVazaONome() throws Exception {
        UUID exercicio = api.criarExercicio(treinador, "Remada fictícia");
        ensinar("EXERCICIO", "rem fict", "Remada fictícia", exercicio, 200);
        banco.update("update exercicio set nome = 'Remada renomeada' where id = ?", exercicio);

        assertThat(doDicionario(treinador).getFirst().path("valorMapeado").asString()).isEqualTo("Remada renomeada");

        JsonNode outro = api.novoTreinador();
        api.post(APELIDOS, outro, Map.of("tipo", "EXERCICIO", "termoOriginal", "curioso", "valorMapeado", "Nada",
                "referenciaId", exercicio), 200);
        assertThat(doDicionario(outro).getFirst().path("valorMapeado").asString()).isEqualTo("Nada");
    }
}
