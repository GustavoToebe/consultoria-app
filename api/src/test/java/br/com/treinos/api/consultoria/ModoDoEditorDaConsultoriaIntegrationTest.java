package br.com.treinos.api.consultoria;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Modo padrão do editor de treino da consultoria (V137, {@code docs/planos/modo-simples-padrao-e-conta.md}, P1, P3 e garantia
 * 3.1): o banco e a entidade nascem AVANCADO, o cadastro de treinador cria SIMPLES; o PUT parcial da marca mantém o valor com o
 * campo ausente (o corpo do app instalado) ou nulo, grava e audita só quando muda, recusa o inválido com 422 sem repetir o valor;
 * outras gravações da consultoria não mexem nele; só com {@code MARCA_ALTERAR}; outra consultoria isolada. Só dados fictícios.
 */
@AutoConfigureMockMvc
class ModoDoEditorDaConsultoriaIntegrationTest extends AbstractIntegrationTest {

    private static final String ACAO = "CONSULTORIA_MODO_DO_EDITOR_ALTERADO";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private ConsultoriaRepository consultorias;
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

    /** O corpo que o app instalado manda hoje: sem {@code modoDoEditor}. */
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
        return api.get("/consultoria", quem, 200).get("modoDoEditor").asString();
    }

    private int eventos(UUID daConsultoria) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and consultoria_id = ?", Integer.class,
                ACAO, daConsultoria);
    }

    @Test
    void bancoEEntidadeNascemAvancadoEOCadastroCriaSimples() {
        String padraoDaColuna = banco.queryForObject("select column_default from information_schema.columns "
                + "where table_name = 'consultoria' and column_name = 'modo_do_editor'", String.class);
        assertThat(padraoDaColuna).as("a V137 deixa as existentes em Avançado").contains("AVANCADO");

        Consultoria semCadastro = consultorias.saveAndFlush(new Consultoria("Consultoria Fictícia Sem Cadastro", "modo-" + UUID.randomUUID()));
        assertThat(banco.queryForObject("select modo_do_editor from consultoria where id = ?", String.class, semCadastro.getId()))
                .isEqualTo("AVANCADO");
        assertThatThrownBy(() -> banco.update("update consultoria set modo_do_editor = 'OUTRO' where id = ?", semCadastro.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThat(banco.queryForObject("select modo_do_editor from consultoria where id = ?", String.class, consultoria))
                .as("consultoria nova pelo cadastro nasce Simples (P1)").isEqualTo("SIMPLES");
    }

    @Test
    void appInstaladoSemOCampoOuComNuloNuncaDevolveOPadraoEValorValidoAuditaSoQuandoMuda() throws Exception {
        assertThat(gravado(treinador)).isEqualTo("SIMPLES");
        assertThat(salvar(treinador, c -> { }).get("modoDoEditor").asString()).as("ausente mantém Simples").isEqualTo("SIMPLES");
        assertThat(salvar(treinador, c -> c.putNull("modoDoEditor")).get("modoDoEditor").asString()).as("nulo mantém Simples").isEqualTo("SIMPLES");
        assertThat(gravado(treinador)).isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isZero();

        assertThat(salvar(treinador, c -> c.put("modoDoEditor", "AVANCADO")).get("modoDoEditor").asString()).isEqualTo("AVANCADO");
        assertThat(eventos(consultoria)).isEqualTo(1);
        assertThat(salvar(treinador, c -> { }).get("modoDoEditor").asString()).as("ausente mantém Avançado").isEqualTo("AVANCADO");
        assertThat(salvar(treinador, c -> c.putNull("modoDoEditor")).get("modoDoEditor").asString()).as("nulo mantém Avançado").isEqualTo("AVANCADO");
        assertThat(salvar(treinador, c -> c.put("modoDoEditor", "AVANCADO")).get("modoDoEditor").asString()).isEqualTo("AVANCADO");
        assertThat(gravado(treinador)).isEqualTo("AVANCADO");
        assertThat(eventos(consultoria)).as("mesmo valor, ausente e nulo não auditam").isEqualTo(1);

        salvar(treinador, c -> c.put("modoDoEditor", "SIMPLES"));
        assertThat(gravado(treinador)).isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isEqualTo(2);
        List<String> resumos = banco.queryForList("select resumo from auditoria where acao = ? and consultoria_id = ?", String.class,
                ACAO, consultoria);
        assertThat(resumos).allSatisfy(r -> assertThat(r).isEqualTo("Alterou o modo padrão do editor de treino da consultoria."));
    }

    @Test
    void documentosPdfPrazoDeContratosELembretesDoFinanceiroNaoMudamOPadrao() throws Exception {
        salvar(treinador, c -> c.put("modoDoEditor", "SIMPLES"));
        var pdf = new LinkedHashMap<String, Object>();
        pdf.put("modelo", "MARCANTE");
        pdf.put("versao", api.get("/consultoria", treinador, 200).get("versao").asLong());
        assertThat(api.put("/consultoria/documentos-pdf", treinador, pdf, 200).get("modoDoEditor").asString()).isEqualTo("SIMPLES");
        api.put("/consultoria/contratos", treinador, Map.of("prazoDias", 5), 200);
        api.put("/financeiro/lembretes", treinador, Map.of("ligado", true, "diasAntes", 3, "noDia", true, "diasDepois", 3,
                "atrasoAvisoLigado", false, "atrasoAvisoDias", 3, "pausaAutomaticaLigada", false, "pausaAutomaticaDias", 10), 200);
        assertThat(gravado(treinador)).isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isZero();
    }

    @Test
    void valorInvalidoE422NoCampoSemRepetirOValorENadaMuda() throws Exception {
        String desconhecido = "VALOR_" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(java.util.Locale.ROOT);
        for (Consumer<ObjectNode> invalido : List.<Consumer<ObjectNode>>of(c -> c.put("modoDoEditor", desconhecido),
                c -> c.put("modoDoEditor", "simples"), c -> c.put("modoDoEditor", ""), c -> c.put("modoDoEditor", 1),
                c -> c.put("modoDoEditor", true), c -> c.putObject("modoDoEditor"))) {
            JsonNode erro = api.put("/consultoria/marca", treinador, corpo(treinador, invalido), 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("MARCA_INVALIDA");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("modoDoEditor");
            assertThat(erro.toString()).doesNotContain(desconhecido).doesNotContain("simples");
        }
        assertThat(gravado(treinador)).isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isZero();
    }

    @Test
    void semMarcaAlterarE403EOutraConsultoriaFicaIsolada() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("TREINO_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.put("/consultoria/marca", membro, corpo(membro, c -> c.put("modoDoEditor", "AVANCADO")), 403);
        assertThat(gravado(membro)).as("o membro lê, mas não grava").isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isZero();

        JsonNode outro = api.novoTreinador();
        salvar(outro, c -> c.put("modoDoEditor", "AVANCADO"));
        assertThat(gravado(outro)).isEqualTo("AVANCADO");
        assertThat(gravado(treinador)).as("a outra consultoria não muda a minha").isEqualTo("SIMPLES");
        assertThat(eventos(consultoria)).isZero();
        assertThat(eventos(consultoriaDe(outro))).isEqualTo(1);
    }
}
