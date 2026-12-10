package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * CRUD, validações, padrão único por (tipoLayout, tipoEnvio), pré-visualização, permissões e isolamento por consultoria
 * dos layouts de comunicação ({@code /layouts}).
 */
@AutoConfigureMockMvc
class LayoutEnvioIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void crudCompletoFiltrosPadraoUnicoEConflitoDeVersao() throws Exception {
        // Criar layout WhatsApp padrão
        JsonNode primeiro = api.post("/layouts", admin, corpo(
                "Aniversário WhatsApp", "ANIVERSARIO", "WHATSAPP", null,
                "Parabéns, #PESSOA.PRIMEIRO_NOME#! Abraços da #CONSULTORIA.NOME#.",
                null, null, null, true, true, null), 201);
        assertThat(primeiro.path("id").asString()).isNotBlank();
        assertThat(primeiro.path("padrao").asBoolean()).isTrue();
        assertThat(primeiro.path("ativo").asBoolean()).isTrue();

        // Nome duplicado case-insensitive -> 409 LAYOUT_NOME_EM_USO
        JsonNode duplicado = api.post("/layouts", admin, corpo(
                "aniversário whatsapp", "ANIVERSARIO", "WHATSAPP", null,
                "Outro texto #PESSOA.PRIMEIRO_NOME#", null, null, null, true, false, null), 409);
        assertThat(duplicado.path("codigo").asString()).isEqualTo("LAYOUT_NOME_EM_USO");

        // Criar segundo layout do mesmo (tipoLayout, tipoEnvio) marcado como padrão -> desmarca o primeiro
        JsonNode segundo = api.post("/layouts", admin, corpo(
                "Aniversário VIP", "ANIVERSARIO", "WHATSAPP", null,
                "Feliz aniversário, #PESSOA.PRIMEIRO_NOME#!", null, null, null, true, true, null), 201);
        assertThat(segundo.path("padrao").asBoolean()).isTrue();
        assertThat(api.get("/layouts/" + primeiro.path("id").asString(), admin, 200).path("padrao").asBoolean()).isFalse();

        // Definir o primeiro novamente como padrão via POST /layouts/{id}/padrao
        JsonNode voltou = api.post("/layouts/" + primeiro.path("id").asString() + "/padrao", admin, Map.of(), 200);
        assertThat(voltou.path("padrao").asBoolean()).isTrue();
        assertThat(api.get("/layouts/" + segundo.path("id").asString(), admin, 200).path("padrao").asBoolean()).isFalse();

        // Criar layout inativo com padrao=true -> padrao forçado a false
        JsonNode inativo = api.post("/layouts", admin, corpo(
                "E-mail Inativo", "ANIVERSARIO", "EMAIL", "Feliz aniversário, #PESSOA.PRIMEIRO_NOME#",
                "<p>Olá #PESSOA.NOME#!</p>", null, null, null, false, true, null), 201);
        assertThat(inativo.path("ativo").asBoolean()).isFalse();
        assertThat(inativo.path("padrao").asBoolean()).isFalse();

        // Listagem com filtros e /ativos (inclui o seed padrão "Parabéns padrão" criado na consultoria)
        assertThat(api.get("/layouts?tipoLayout=ANIVERSARIO&tipoEnvio=WHATSAPP&busca=vip", admin, 200)).hasSize(1);
        assertThat(api.get("/layouts/ativos?tipoLayout=ANIVERSARIO&tipoEnvio=EMAIL", admin, 200)).isEmpty();
        assertThat(api.get("/layouts/ativos?tipoLayout=ANIVERSARIO&tipoEnvio=WHATSAPP", admin, 200)).hasSize(3);

        // Atualizar com versão correta e conflito 409 com versão velha
        long versaoAtual = voltou.path("versao").asLong();
        JsonNode atualizado = api.put("/layouts/" + primeiro.path("id").asString(), admin, corpo(
                "Aniversário WhatsApp Atualizado", "ANIVERSARIO", "WHATSAPP", null,
                "Tudo de bom, #PESSOA.PRIMEIRO_NOME#!", null, null, null, true, true, versaoAtual), 200);
        assertThat(atualizado.path("nome").asString()).isEqualTo("Aniversário WhatsApp Atualizado");
        assertThat(api.put("/layouts/" + primeiro.path("id").asString(), admin, corpo(
                "Conflito", "ANIVERSARIO", "WHATSAPP", null, "Oi", null, null, null, true, false, versaoAtual), 409)
                .path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");

        // Excluir
        api.delete("/layouts/" + segundo.path("id").asString(), admin, 204);
        api.get("/layouts/" + segundo.path("id").asString(), admin, 404);
    }

    @Test
    void validacoesTagsDesconhecidasPreVisualizacaoEIsolamentoEntreConsultorias() throws Exception {
        // Tag desconhecida -> 422 LAYOUT_INVALIDO
        JsonNode invalido = api.post("/layouts", admin, corpo(
                "Inválido", "ANIVERSARIO", "WHATSAPP", null,
                "Oi #TAG.INEXISTENTE#!", null, null, null, true, false, null), 422);
        assertThat(invalido.path("codigo").asString()).isEqualTo("LAYOUT_INVALIDO");
        assertThat(invalido.path("fieldErrors").get(0).path("field").asString()).isEqualTo("conteudo");
        assertThat(invalido.path("fieldErrors").get(0).path("message").asString())
                .isEqualTo("Tags não permitidas neste tipo: #TAG.INEXISTENTE#.");

        // Tag do catálogo que a tela de parabéns não preenche (#DATA.HOJE#) também é recusada, e o erro diz quais
        JsonNode naoPreenchida = api.post("/layouts", admin, corpo(
                "Não preenchida", "ANIVERSARIO", "WHATSAPP", null,
                "Oi #PESSOA.PRIMEIRO_NOME#, hoje é #DATA.HOJE# e o plano é #PLANO.NOME#!", null, null, null, true, false, null), 422);
        assertThat(naoPreenchida.path("fieldErrors").get(0).path("message").asString())
                .isEqualTo("Tags não permitidas neste tipo: #DATA.HOJE#, #PLANO.NOME#.");
        JsonNode assuntoInvalido = api.post("/layouts", admin, corpo(
                "Assunto inválido", "ANIVERSARIO", "EMAIL", "Parabéns #LINK.VITRINE#",
                "<p>Oi #PESSOA.NOME#!</p>", null, null, null, true, false, null), 422);
        assertThat(assuntoInvalido.path("fieldErrors").get(0).path("field").asString()).isEqualTo("assunto");
        assertThat(assuntoInvalido.path("fieldErrors").get(0).path("message").asString())
                .isEqualTo("Tags não permitidas no assunto: #LINK.VITRINE#.");
        // Tipo sem tela de envio segue com o catálogo largo
        api.post("/layouts", admin, corpo(
                "Cobrança com data", "COBRANCA", "WHATSAPP", null,
                "Oi #PESSOA.PRIMEIRO_NOME#, hoje é #DATA.HOJE#: #COBRANCA.VALOR#.", null, null, null, true, false, null), 201);

        // Tags do tipo: só as que a tela de parabéns preenche
        JsonNode tags = api.get("/layouts/tags?tipoLayout=ANIVERSARIO", admin, 200);
        assertThat(tags.valueStream().map(n -> n.path("codigo").asString()).toList())
                .containsExactlyInAnyOrder("#CONSULTORIA.NOME#", "#PESSOA.NOME#", "#PESSOA.PRIMEIRO_NOME#", "#ANIVERSARIO.DIA_MES#");

        // Pré-visualização WhatsApp e E-mail
        JsonNode previaWa = api.post("/layouts/pre-visualizar", admin, Map.of(
                "tipoLayout", "ANIVERSARIO",
                "tipoEnvio", "WHATSAPP",
                "conteudo", "Oi #PESSOA.PRIMEIRO_NOME# da #CONSULTORIA.NOME# (#DATA.HOJE#)!"), 200);
        assertThat(previaWa.path("assunto").isNull()).isTrue();
        assertThat(previaWa.path("conteudo").asString())
                .doesNotContain("#PESSOA.PRIMEIRO_NOME#")
                .doesNotContain("#DATA.HOJE#");

        // WhatsApp Oficial com modelo válido (aceita com ou sem # e normaliza para #CONTEXTO.CAMPO#)
        JsonNode oficial = api.post("/layouts", admin, corpo(
                "Oficial Aniversário", "ANIVERSARIO", "WHATSAPP_OFICIAL", null,
                "Olá {{1}}, parabéns da {{2}}!", "parabens_aluno", "pt_BR",
                List.of("#PESSOA.PRIMEIRO_NOME#", "CONSULTORIA.NOME"), true, true, null), 201);
        assertThat(oficial.path("metaModeloNome").asString()).isEqualTo("parabens_aluno");
        assertThat(oficial.path("metaVariaveis").valueStream().map(JsonNode::asString).toList())
                .containsExactly("#PESSOA.PRIMEIRO_NOME#", "#CONSULTORIA.NOME#");

        // Isolamento por consultoria -> outra consultoria recebe 404
        JsonNode outra = api.novoTreinador();
        String id = oficial.path("id").asString();
        api.get("/layouts/" + id, outra, 404);
        api.put("/layouts/" + id, outra, corpo(
                "Tentativa", "ANIVERSARIO", "WHATSAPP", null, "Oi", null, null, null, true, false, 0L), 404);
        api.post("/layouts/" + id + "/padrao", outra, Map.of(), 404);
        api.delete("/layouts/" + id, outra, 404);
    }

    private static Map<String, Object> corpo(String nome, String tipoLayout, String tipoEnvio, String assunto,
                                             String conteudo, String metaModeloNome, String metaModeloIdioma,
                                             List<String> metaVariaveis, boolean ativo, boolean padrao, Long versao) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("nome", nome);
        m.put("tipoLayout", tipoLayout);
        m.put("tipoEnvio", tipoEnvio);
        m.put("assunto", assunto);
        m.put("conteudo", conteudo);
        m.put("metaModeloNome", metaModeloNome);
        m.put("metaModeloIdioma", metaModeloIdioma);
        m.put("metaVariaveis", metaVariaveis);
        m.put("ativo", ativo);
        m.put("padrao", padrao);
        m.put("versao", versao);
        return m;
    }
}
