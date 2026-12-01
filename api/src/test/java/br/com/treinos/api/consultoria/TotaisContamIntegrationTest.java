package br.com.treinos.api.consultoria;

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
 * Totais de volume e séries (V125): {@code totaisContam} no PUT parcial da marca (ausente mantém, valor altera, {@code null}
 * volta a {@code TODAS}, inválido 422 sem repetir o valor), só com {@code MARCA_ALTERAR}, auditado só quando muda e com resumo
 * fixo, e entregue ao aluno em {@code GET /eu} (sempre, só o da própria consultoria). Corpo JSON cru, sem a chave quando
 * ausente. Só dados fictícios.
 */
@AutoConfigureMockMvc
class TotaisContamIntegrationTest extends AbstractIntegrationTest {

    private static final String ACAO = "TOTAIS_DO_TREINO_ALTERADOS";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        consultoria = consultoriaDe(treinador);
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where email = ?", UUID.class,
                login.get("usuario").get("email").asString());
    }

    private ObjectNode corpo(JsonNode quem, Consumer<ObjectNode> extra) throws Exception {
        long versao = api.get("/consultoria", quem, 200).get("versao").asLong();
        ObjectNode corpo = json.createObjectNode().put("nome", "SARAIVA TEAM").put("corPrimaria", "#C62828")
                .put("fonteTitulo", "PADRAO").put("temaPadrao", "CLARO").put("versao", versao);
        extra.accept(corpo);
        return corpo;
    }

    private JsonNode salvar(JsonNode quem, Consumer<ObjectNode> extra) throws Exception {
        return api.put("/consultoria/marca", quem, corpo(quem, extra), 200);
    }

    private String gravado(JsonNode quem) throws Exception {
        return api.get("/consultoria", quem, 200).get("totaisContam").asString();
    }

    private int eventos(UUID daConsultoria) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and consultoria_id = ?", Integer.class,
                ACAO, daConsultoria);
    }

    @Test
    void ausenteMantemValorAlteraENuloVoltaATodasAuditandoSoQuandoMuda() throws Exception {
        assertThat(gravado(treinador)).as("padrão de quem nunca escolheu").isEqualTo("TODAS");

        assertThat(salvar(treinador, c -> c.put("totaisContam", "SO_TRABALHO")).get("totaisContam").asString()).isEqualTo("SO_TRABALHO");
        assertThat(eventos(consultoria)).isEqualTo(1);

        assertThat(salvar(treinador, c -> { }).get("totaisContam").asString()).as("ausente mantém").isEqualTo("SO_TRABALHO");
        assertThat(salvar(treinador, c -> c.put("totaisContam", "SO_TRABALHO")).get("totaisContam").asString()).isEqualTo("SO_TRABALHO");
        assertThat(eventos(consultoria)).as("mesmo valor ou ausente não audita").isEqualTo(1);

        assertThat(salvar(treinador, c -> c.putNull("totaisContam")).get("totaisContam").asString()).as("nulo volta ao padrão").isEqualTo("TODAS");
        assertThat(gravado(treinador)).isEqualTo("TODAS");
        assertThat(eventos(consultoria)).isEqualTo(2);

        salvar(treinador, c -> c.put("totaisContam", "TODAS"));
        assertThat(eventos(consultoria)).isEqualTo(2);

        List<String> resumos = banco.queryForList("select resumo from auditoria where acao = ? and consultoria_id = ?", String.class,
                ACAO, consultoria);
        assertThat(resumos).allSatisfy(r -> assertThat(r).doesNotContain("TODAS").doesNotContain("SO_TRABALHO")
                .isEqualTo("Alterou o que entra nos totais de volume e séries do treino."));
    }

    @Test
    void valorForaDaListaE422NoCampoSemRepetirOValorENadaMuda() throws Exception {
        salvar(treinador, c -> c.put("totaisContam", "SO_TRABALHO"));
        String desconhecido = "VALOR_" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(java.util.Locale.ROOT);
        for (Consumer<ObjectNode> invalido : List.<Consumer<ObjectNode>>of(c -> c.put("totaisContam", desconhecido),
                c -> c.put("totaisContam", "so_trabalho"), c -> c.put("totaisContam", ""), c -> c.put("totaisContam", 1),
                c -> c.put("totaisContam", true), c -> c.putObject("totaisContam"))) {
            JsonNode erro = api.put("/consultoria/marca", treinador, corpo(treinador, invalido), 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("MARCA_INVALIDA");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("totaisContam");
            assertThat(erro.toString()).doesNotContain(desconhecido).doesNotContain("so_trabalho");
        }
        assertThat(gravado(treinador)).isEqualTo("SO_TRABALHO");
        assertThat(eventos(consultoria)).isEqualTo(1);
    }

    @Test
    void semMarcaAlterarE403EOutraConsultoriaFicaIsolada() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("TREINO_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.put("/consultoria/marca", membro, corpo(membro, c -> c.put("totaisContam", "SO_TRABALHO")), 403);
        assertThat(gravado(membro)).as("o membro lê, mas não grava").isEqualTo("TODAS");
        assertThat(eventos(consultoria)).isZero();

        JsonNode outro = api.novoTreinador();
        salvar(outro, c -> c.put("totaisContam", "SO_TRABALHO"));
        assertThat(gravado(outro)).isEqualTo("SO_TRABALHO");
        assertThat(gravado(treinador)).isEqualTo("TODAS");
        assertThat(eventos(consultoria)).isZero();
        assertThat(eventos(consultoriaDe(outro))).isEqualTo(1);
    }

    @Test
    void alunoRecebeSempreOValorDaPropriaConsultoriaNoEuEOTreinadorNao() throws Exception {
        JsonNode aluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Totais Fictício"));
        assertThat(api.get("/eu", aluno, 200).get("totaisContam").asString()).as("sempre vem, mesmo sem escolha").isEqualTo("TODAS");
        assertThat(api.get("/eu", treinador, 200).has("totaisContam")).as("o treinador lê em GET /consultoria").isFalse();

        JsonNode outro = api.novoTreinador();
        JsonNode alunoDoOutro = api.convidarEEntrar(outro, api.criarAluno(outro, "Aluno Outro Fictício"));
        salvar(outro, c -> c.put("totaisContam", "SO_TRABALHO"));
        assertThat(api.get("/eu", alunoDoOutro, 200).get("totaisContam").asString()).isEqualTo("SO_TRABALHO");
        assertThat(api.get("/eu", aluno, 200).get("totaisContam").asString()).isEqualTo("TODAS");

        salvar(treinador, c -> c.put("totaisContam", "SO_TRABALHO"));
        salvar(outro, c -> c.putNull("totaisContam"));
        assertThat(api.get("/eu", aluno, 200).get("totaisContam").asString()).isEqualTo("SO_TRABALHO");
        assertThat(api.get("/eu", alunoDoOutro, 200).get("totaisContam").asString()).isEqualTo("TODAS");
    }
}
