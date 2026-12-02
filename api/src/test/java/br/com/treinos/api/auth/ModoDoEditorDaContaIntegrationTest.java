package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Modo do editor de treino na conta do treinador (V134, {@code docs/planos/modo-simples-padrao-e-conta.md}, P4): {@code GET /eu}
 * sem o campo enquanto ele nunca escolheu; {@code PUT /eu/modo-do-editor} por inteiro (valor grava, {@code null} limpa), sempre o
 * próprio usuário, idempotente, sem auditoria; inválido 422 sem repetir o valor; aluno 403 e nunca recebe o campo. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ModoDoEditorDaContaIntegrationTest extends AbstractIntegrationTest {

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

    private JsonNode gravar(JsonNode quem, Consumer<ObjectNode> corpo, int esperado) throws Exception {
        ObjectNode c = json.createObjectNode();
        corpo.accept(c);
        return api.put("/eu/modo-do-editor", quem, c, esperado);
    }

    /** {@code GET /eu} omite os nulos: sem a chave = nunca escolheu. */
    private String doEu(JsonNode quem) throws Exception {
        JsonNode eu = api.get("/eu", quem, 200);
        return eu.has("modoDoEditor") ? eu.get("modoDoEditor").asString() : null;
    }

    private String gravadoNoBanco(JsonNode quem) {
        return banco.queryForObject("select modo_do_editor from usuario where email = ?", String.class,
                quem.get("usuario").get("email").asString());
    }

    @Test
    void comecaNuloTrocaRefleteNoEuENuloLimpaSemAuditar() throws Exception {
        assertThat(doEu(treinador)).as("nunca escolheu").isNull();

        JsonNode resposta = gravar(treinador, c -> c.put("modoDoEditor", "SIMPLES"), 200);
        assertThat(resposta.get("modoDoEditor").asString()).isEqualTo("SIMPLES");
        assertThat(doEu(treinador)).isEqualTo("SIMPLES");
        assertThat(gravar(treinador, c -> c.put("modoDoEditor", "SIMPLES"), 200).get("modoDoEditor").asString()).as("idempotente").isEqualTo("SIMPLES");

        gravar(treinador, c -> c.put("modoDoEditor", "AVANCADO"), 200);
        assertThat(doEu(treinador)).isEqualTo("AVANCADO");

        resposta = gravar(treinador, c -> c.putNull("modoDoEditor"), 200);
        assertThat(resposta.has("modoDoEditor")).as("a resposta traz a chave mesmo nula").isTrue();
        assertThat(resposta.get("modoDoEditor").isNull()).isTrue();
        assertThat(doEu(treinador)).as("nulo limpa: volta a seguir o padrão da consultoria").isNull();
        assertThat(gravadoNoBanco(treinador)).isNull();

        gravar(treinador, c -> c.put("modoDoEditor", "AVANCADO"), 200);
        gravar(treinador, c -> { }, 200);
        assertThat(doEu(treinador)).as("ausente também limpa (corpo por inteiro)").isNull();

        UUID usuario = UUID.fromString(treinador.get("usuario").get("id").asString());
        assertThat(banco.queryForObject("select count(*) from auditoria where usuario_id = ? and acao like '%MODO_DO_EDITOR%'", Integer.class, usuario))
                .as("preferência pessoal não é auditada").isZero();
    }

    @Test
    void valorInvalidoE422NoCampoSemRepetirOValorENadaMuda() throws Exception {
        gravar(treinador, c -> c.put("modoDoEditor", "SIMPLES"), 200);
        String desconhecido = "VALOR_" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(java.util.Locale.ROOT);
        for (Consumer<ObjectNode> invalido : List.<Consumer<ObjectNode>>of(c -> c.put("modoDoEditor", desconhecido),
                c -> c.put("modoDoEditor", "avancado"), c -> c.put("modoDoEditor", ""), c -> c.put("modoDoEditor", 1),
                c -> c.put("modoDoEditor", true), c -> c.putObject("modoDoEditor"))) {
            JsonNode erro = gravar(treinador, invalido, 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("MODO_DO_EDITOR_INVALIDO");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("modoDoEditor");
            assertThat(erro.toString()).doesNotContain(desconhecido).doesNotContain("avancado");
        }
        assertThat(doEu(treinador)).isEqualTo("SIMPLES");
    }

    @Test
    void alunoE403ENuncaRecebeOCampo() throws Exception {
        JsonNode aluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Modo Fictício"));
        gravar(aluno, c -> c.put("modoDoEditor", "SIMPLES"), 403);
        assertThat(doEu(aluno)).isNull();
        assertThat(gravadoNoBanco(aluno)).isNull();
    }

    @Test
    void cadaTreinadorSoAlteraOProprioEOutraConsultoriaFicaIsolada() throws Exception {
        // Membro sem permissão nenhuma além de ler treino: a preferência é da conta, não pede permissão extra.
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("TREINO_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        JsonNode outro = api.novoTreinador();

        gravar(treinador, c -> c.put("modoDoEditor", "AVANCADO"), 200);
        gravar(membro, c -> c.put("modoDoEditor", "SIMPLES"), 200);
        assertThat(doEu(treinador)).isEqualTo("AVANCADO");
        assertThat(doEu(membro)).isEqualTo("SIMPLES");
        assertThat(doEu(outro)).as("outra consultoria não é tocada").isNull();

        gravar(outro, c -> c.put("modoDoEditor", "SIMPLES"), 200);
        gravar(membro, c -> c.putNull("modoDoEditor"), 200);
        assertThat(doEu(treinador)).isEqualTo("AVANCADO");
        assertThat(doEu(membro)).isNull();
        assertThat(doEu(outro)).isEqualTo("SIMPLES");
    }
}
