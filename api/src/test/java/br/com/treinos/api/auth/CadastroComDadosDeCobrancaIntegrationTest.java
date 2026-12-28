package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.termos.Termos;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Dados de cobrança do cadastro de treinador (contrato 6.8 estendido): cada campo obrigatório ausente e cada formato inválido é 400
 * {@code DADOS_INVALIDOS} com a mensagem fixa no campo certo (o app a mostra embaixo do campo), sem repetir o valor e sem gravar o
 * pedido; só o complemento é opcional; os dados ficam no pedido até a confirmação e saem com ele. O corpo que
 * vai à Central está no {@code TesteGratisNoCadastroIntegrationTest}. Só dados fictícios.
 */
@AutoConfigureMockMvc
class CadastroComDadosDeCobrancaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void cadaCampoObrigatorioAusenteDa400ComAMensagemNoCampo() throws Exception {
        Map<String, String> mensagens = new LinkedHashMap<>();
        mensagens.put("whatsapp", "Informe o WhatsApp.");
        mensagens.put("tipoPessoa", "Escolha pessoa física ou jurídica.");
        mensagens.put("documento", "Informe o CPF ou o CNPJ.");
        mensagens.put("nomeCobranca", "Informe o nome ou a razão social.");
        mensagens.put("cep", "Informe o CEP.");
        mensagens.put("logradouro", "Informe a rua.");
        mensagens.put("numero", "Informe o número.");
        mensagens.put("bairro", "Informe o bairro.");
        mensagens.put("cidade", "Informe a cidade.");
        mensagens.put("uf", "Informe a UF.");
        for (var caso : mensagens.entrySet()) {
            String email = ApiDeTeste.emailUnico("sem-" + caso.getKey().toLowerCase(java.util.Locale.ROOT));
            Map<String, Object> corpo = corpo(email);
            corpo.remove(caso.getKey());
            assertThat(mensagensDoCampo(pedir(corpo, 400), caso.getKey())).as(caso.getKey()).contains(caso.getValue());
            // Em branco é o mesmo que ausente.
            corpo.put(caso.getKey(), "   ");
            assertThat(mensagensDoCampo(pedir(corpo, 400), caso.getKey())).as(caso.getKey() + " em branco").contains(caso.getValue());
            assertThat(pendentes(email)).as("nada gravado sem o " + caso.getKey()).isZero();
        }
    }

    @Test
    void documentoInvalidoOuDoOutroTipoDa400SemRepetirOValor() throws Exception {
        String[][] casos = {
                {"PF", "111.111.111-11", "CPF inválido."},
                {"PF", "529.982.247-26", "CPF inválido."},
                {"PF", "11.222.333/0001-81", "Para pessoa física, informe o CPF."},
                {"PJ", "529.982.247-25", "Para pessoa jurídica, informe o CNPJ."},
                {"PJ", "11.222.333/0001-80", "CNPJ inválido."},
        };
        for (String[] caso : casos) {
            String email = ApiDeTeste.emailUnico("documento");
            Map<String, Object> corpo = corpo(email);
            corpo.put("tipoPessoa", caso[0]);
            corpo.put("documento", caso[1]);
            JsonNode erro = pedir(corpo, 400);
            assertThat(erro.path("codigo").asString()).isEqualTo("DADOS_INVALIDOS");
            assertThat(mensagensDoCampo(erro, "documento")).as(caso[1]).contains(caso[2]);
            assertThat(erro.toString()).doesNotContain(caso[1]).doesNotContain(caso[1].replaceAll("\\D", ""));
            assertThat(pendentes(email)).isZero();
        }
        Map<String, Object> corpo = corpo(ApiDeTeste.emailUnico("tipo"));
        corpo.put("tipoPessoa", "MEI");
        assertThat(mensagensDoCampo(pedir(corpo, 400), "tipoPessoa")).contains("Escolha pessoa física ou jurídica.");
    }

    @Test
    void whatsappCepEUfForaDoFormatoDao400NoCampo() throws Exception {
        String[][] casos = {
                {"whatsapp", "4599", "WhatsApp inválido. Informe o DDD e o número."},
                {"whatsapp", "+351 12", "WhatsApp inválido. Informe o código do país e o número."},
                {"cep", "8580-00", "CEP inválido. Informe os 8 dígitos."},
                {"uf", "XX", "UF inválida."},
        };
        for (String[] caso : casos) {
            String email = ApiDeTeste.emailUnico("formato");
            Map<String, Object> corpo = corpo(email);
            corpo.put(caso[0], caso[1]);
            JsonNode erro = pedir(corpo, 400);
            assertThat(mensagensDoCampo(erro, caso[0])).as(caso[0]).contains(caso[2]);
            assertThat(erro.toString()).doesNotContain(caso[1]);
            assertThat(pendentes(email)).isZero();
        }
    }

    @Test
    void whatsappEstrangeiroValidoEhAceitoENormalizado() throws Exception {
        String email = ApiDeTeste.emailUnico("estrangeiro");
        Map<String, Object> corpo = corpo(email);
        corpo.put("whatsapp", "+351 912-345-678");
        pedir(corpo, 202);
        JsonNode guardado = json.readTree(banco.queryForObject("select dados_cobranca from cadastro_pendente where lower(email) = ?",
                String.class, email));
        assertThat(guardado.path("whatsapp").asString()).isEqualTo("+351 912345678");
    }

    @Test
    void semComplementoVale202EOsDadosSaemComOPedidoConfirmado() throws Exception {
        String email = ApiDeTeste.emailUnico("opcionais");
        Map<String, Object> corpo = corpo(email);
        corpo.put("complemento", "");
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();
        pedir(corpo, 202);
        String codigo = ApiDeTeste.codigoDoCadastro(ApiDeTeste.aguardarMensagemDeCadastro(email, antes));

        JsonNode guardado = json.readTree(banco.queryForObject("select dados_cobranca from cadastro_pendente where lower(email) = ?",
                String.class, email));
        assertThat(guardado.path("nomeCobranca").asString()).isEqualTo("Pessoa Fictícia");
        assertThat(guardado.path("complemento").isNull()).isTrue();
        assertThat(guardado.path("documento").asString()).matches("\\d{11}");

        MvcResult confirmado = mvc.perform(post("/auth/cadastro-treinador/confirmar").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO)))).andReturn();
        assertThat(confirmado.getResponse().getStatus()).isEqualTo(200);
        assertThat(pendentes(email)).as("o pedido, com os dados de cobrança, sai na confirmação").isZero();
        // Cadastro novo já grava usuario.telefone formatado e nasce sem dados_cobranca_pendentes.
        assertThat(banco.queryForObject("select telefone from usuario where lower(email) = ?", String.class, email))
                .isEqualTo("(45) 99999-8888");
        assertThat(banco.queryForObject(
                "select c.dados_cobranca_pendentes from consultoria c join usuario u on u.consultoria_id = c.id where lower(u.email) = ?",
                Boolean.class, email)).isFalse();
    }

    @Test
    void novoPedidoDoMesmoEmailTrocaOsDadosDeCobranca() throws Exception {
        String email = ApiDeTeste.emailUnico("troca");
        pedir(corpo(email), 202);
        Map<String, Object> segundo = corpo(email);
        segundo.put("cidade", "Toledo");
        pedir(segundo, 202);
        JsonNode guardado = json.readTree(banco.queryForObject("select dados_cobranca from cadastro_pendente where lower(email) = ?",
                String.class, email));
        assertThat(guardado.path("cidade").asString()).isEqualTo("Toledo");
    }

    // ---- ajudantes ----

    private static Map<String, Object> corpo(String email) {
        return ApiDeTeste.pedidoDeCadastro("Consultoria " + email, "Pessoa Fictícia", email);
    }

    private JsonNode pedir(Map<String, Object> corpo, int esperado) throws Exception {
        MvcResult r = mvc.perform(post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andReturn();
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(r.getResponse().getStatus()).as(texto).isEqualTo(esperado);
        return json.readTree(texto);
    }

    /** As mensagens do campo (o mesmo campo pode ter duas, por exemplo em branco e grande demais). */
    private static List<String> mensagensDoCampo(JsonNode erro, String campo) {
        List<String> mensagens = new ArrayList<>();
        for (JsonNode problema : erro.path("fieldErrors")) {
            if (campo.equals(problema.path("field").asString())) {
                mensagens.add(problema.path("message").asString());
            }
        }
        return mensagens;
    }

    private int pendentes(String email) {
        return banco.queryForObject("select count(*) from cadastro_pendente where lower(email) = ?", Integer.class, email);
    }
}
