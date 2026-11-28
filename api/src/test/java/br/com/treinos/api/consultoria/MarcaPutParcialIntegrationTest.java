package br.com.treinos.api.consultoria;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code PUT /consultoria/marca} com campo ausente não muda nada: só um valor enviado (inclusive vazio ou {@code null}, de
 * propósito) altera. O corpo é JSON cru montado à mão, sem a chave (não um record serializado com nulo). Só dados fictícios.
 */
@AutoConfigureMockMvc
class MarcaPutParcialIntegrationTest extends AbstractIntegrationTest {

    private static final String ACAO_DA_FASE = "TEXTO_DA_FASE_DO_CICLO_ALTERADO";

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
        consultoria = banco.queryForObject("select consultoria_id from usuario where email = ?", UUID.class,
                treinador.get("usuario").get("email").asString());
    }

    /** Só os campos obrigatórios e a versão lida; {@code extra} põe (ou não) os campos do caso. */
    private JsonNode salvar(Consumer<ObjectNode> extra) throws Exception {
        long versao = api.get("/consultoria", treinador, 200).get("versao").asLong();
        ObjectNode corpo = json.createObjectNode().put("nome", "SARAIVA TEAM").put("corPrimaria", "#C62828")
                .put("fonteTitulo", "PADRAO").put("temaPadrao", "CLARO").put("versao", versao);
        extra.accept(corpo);
        return api.put("/consultoria/marca", treinador, corpo, 200);
    }

    private static void fases(ObjectNode corpo, String menstrual, String folicular, String ovulatoria, String lutea) {
        corpo.putObject("textosFasesCiclo").put("menstrual", menstrual).put("folicular", folicular)
                .put("ovulatoria", ovulatoria).put("lutea", lutea);
    }

    private int eventosDasFases() {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and consultoria_id = ?", Integer.class,
                ACAO_DA_FASE, consultoria);
    }

    private JsonNode textos() throws Exception {
        return api.get("/consultoria", treinador, 200).get("textosFasesCiclo");
    }

    @Test
    void textosDasFasesAusentesOuNulosMantemAsQuatroSemEvento() throws Exception {
        salvar(c -> fases(c, "Fase A fictícia", "Fase B fictícia", "Fase C fictícia", "Fase D fictícia"));
        assertThat(eventosDasFases()).isEqualTo(4);

        JsonNode resposta = salvar(c -> { });
        assertThat(resposta.get("textosFasesCiclo").get("menstrual").asString()).isEqualTo("Fase A fictícia");
        salvar(c -> c.putNull("textosFasesCiclo"));

        JsonNode gravados = textos();
        assertThat(gravados.get("menstrual").asString()).isEqualTo("Fase A fictícia");
        assertThat(gravados.get("folicular").asString()).isEqualTo("Fase B fictícia");
        assertThat(gravados.get("ovulatoria").asString()).isEqualTo("Fase C fictícia");
        assertThat(gravados.get("lutea").asString()).isEqualTo("Fase D fictícia");
        assertThat(eventosDasFases()).isEqualTo(4);
    }

    @Test
    void textosDasFasesComTextoAlteramEVaziosDePropositoLimpam() throws Exception {
        salvar(c -> fases(c, "Fase A fictícia", "Fase B fictícia", "Fase C fictícia", "Fase D fictícia"));

        salvar(c -> fases(c, "Fase A nova fictícia", "Fase B fictícia", "Fase C fictícia", "Fase D fictícia"));
        assertThat(textos().get("menstrual").asString()).isEqualTo("Fase A nova fictícia");
        assertThat(eventosDasFases()).isEqualTo(5);

        salvar(c -> fases(c, "", "  ", "", ""));
        JsonNode limpos = textos();
        assertThat(limpos.get("menstrual").isNull()).isTrue();
        assertThat(limpos.get("folicular").isNull()).isTrue();
        assertThat(limpos.get("ovulatoria").isNull()).isTrue();
        assertThat(limpos.get("lutea").isNull()).isTrue();
        assertThat(eventosDasFases()).isEqualTo(9);
    }

    @Test
    void prazoPadraoAusenteMantemNuloExplicitoLimpaEValorAltera() throws Exception {
        assertThat(salvar(c -> c.put("diasAtualizacaoPadrao", 15)).get("diasAtualizacaoPadrao").asInt()).isEqualTo(15);

        assertThat(salvar(c -> { }).get("diasAtualizacaoPadrao").asInt()).isEqualTo(15);
        assertThat(api.get("/consultoria", treinador, 200).get("diasAtualizacaoPadrao").asInt()).isEqualTo(15);

        assertThat(salvar(c -> c.put("diasAtualizacaoPadrao", 30)).get("diasAtualizacaoPadrao").asInt()).isEqualTo(30);

        assertThat(salvar(c -> c.putNull("diasAtualizacaoPadrao")).get("diasAtualizacaoPadrao").isNull()).isTrue();
        assertThat(api.get("/consultoria", treinador, 200).get("diasAtualizacaoPadrao").isNull()).isTrue();
    }

    @Test
    void prazoPadraoForaDaFaixaOuNaoInteiroERecusadoNoCampo() throws Exception {
        salvar(c -> c.put("diasAtualizacaoPadrao", 15));
        long versao = api.get("/consultoria", treinador, 200).get("versao").asLong();
        for (Consumer<ObjectNode> invalido : java.util.List.<Consumer<ObjectNode>>of(c -> c.put("diasAtualizacaoPadrao", 0),
                c -> c.put("diasAtualizacaoPadrao", 366), c -> c.put("diasAtualizacaoPadrao", 1.5),
                c -> c.put("diasAtualizacaoPadrao", "15"), c -> c.put("diasAtualizacaoPadrao", true))) {
            ObjectNode corpo = json.createObjectNode().put("nome", "SARAIVA TEAM").put("corPrimaria", "#C62828")
                    .put("fonteTitulo", "PADRAO").put("temaPadrao", "CLARO").put("versao", versao);
            invalido.accept(corpo);
            JsonNode erro = api.put("/consultoria/marca", treinador, corpo, 422);
            assertThat(erro.path("codigo").asString()).isEqualTo("MARCA_INVALIDA");
            assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("diasAtualizacaoPadrao");
        }
        assertThat(api.get("/consultoria", treinador, 200).get("diasAtualizacaoPadrao").asInt()).isEqualTo(15);
    }
}
